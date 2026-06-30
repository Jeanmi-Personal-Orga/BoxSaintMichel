import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { verifyAuth } from '../lib/jwt.js'
import { sendInvitationEmail } from '../lib/email.js'
import { randomUUID } from 'node:crypto'

export async function invitationRoutes(app: FastifyInstance) {
  // Créer une invitation
  app.post('/api/sites/:siteId/invitations', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const { siteId } = request.params as { siteId: string }
    const { email, role } = request.body as { email: string; role?: string }

    if (!email) return reply.status(400).send({ error: 'Email requis' })

    const site = await prisma.site.findUnique({ where: { id: siteId } })
    if (!site) return reply.status(404).send({ error: 'Site introuvable' })

    const memberRole = role || 'viewer'
    if (!['admin', 'manager', 'viewer'].includes(memberRole)) {
      return reply.status(400).send({ error: 'Rôle invalide' })
    }

    const token = randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '')
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

    const invitation = await prisma.siteInvitation.create({
      data: {
        siteId,
        email,
        role: memberRole as any,
        token,
        invitedById: user.id,
        expiresAt,
      },
    })

    const invitedByUser = await prisma.user.findUnique({ where: { id: user.id } })

    try {
      await sendInvitationEmail({
        to: email,
        siteName: site.name,
        invitedByName: invitedByUser?.name || user.email,
        token,
      })
    } catch (err) {
      app.log.error(err, 'Failed to send invitation email')
    }

    return reply.status(201).send({ id: invitation.id, email, role: memberRole, status: 'pending', token })
  })

  // Liste des invitations pour un site
  app.get('/api/sites/:siteId/invitations', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const { siteId } = request.params as { siteId: string }
    const invitations = await prisma.siteInvitation.findMany({
      where: { siteId },
      orderBy: { createdAt: 'desc' },
      include: { invitedBy: { select: { name: true, email: true } } },
    })
    return invitations
  })

  // Annuler une invitation
  app.delete('/api/sites/:siteId/invitations/:invitationId', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const { siteId, invitationId } = request.params as { siteId: string; invitationId: string }

    const invitation = await prisma.siteInvitation.findUnique({ where: { id: invitationId } })
    if (!invitation || invitation.siteId !== siteId) {
      return reply.status(404).send({ error: 'Invitation introuvable' })
    }

    await prisma.siteInvitation.delete({ where: { id: invitationId } })
    return reply.status(204).send()
  })

  // Accepter une invitation (via le lien dans l'email)
  app.post('/api/invitations/:token/accept', async (request, reply) => {
    const { token } = request.params as { token: string }

    const invitation = await prisma.siteInvitation.findUnique({ where: { token } })
    if (!invitation) return reply.status(404).send({ error: 'Invitation introuvable' })

    if (invitation.status !== 'pending') {
      return reply.status(400).send({ error: 'Cette invitation a déjà été utilisée ou expirée' })
    }

    if (new Date() > invitation.expiresAt) {
      await prisma.siteInvitation.update({ where: { id: invitation.id }, data: { status: 'expired' } })
      return reply.status(400).send({ error: 'Cette invitation a expiré' })
    }

    const user = await prisma.user.findUnique({ where: { email: invitation.email } })
    if (!user) {
      return reply.status(404).send({
        error: 'Aucun compte trouvé avec cet email. Veuillez d\'abord créer un compte.',
      })
    }

    const existing = await prisma.siteUser.findUnique({
      where: { siteId_userId: { siteId: invitation.siteId, userId: user.id } },
    })
    if (existing) {
      await prisma.siteInvitation.update({ where: { id: invitation.id }, data: { status: 'accepted' } })
      return reply.status(400).send({ error: 'Vous êtes déjà membre de ce site' })
    }

    await prisma.siteUser.create({
      data: { siteId: invitation.siteId, userId: user.id, role: invitation.role },
    })

    await prisma.siteInvitation.update({ where: { id: invitation.id }, data: { status: 'accepted' } })

    return { message: 'Invitation acceptée', siteId: invitation.siteId }
  })

  // Obtenir les invitations en attente pour l'utilisateur connecté
  app.get('/api/invitations/pending', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const invitations = await prisma.siteInvitation.findMany({
      where: { email: user.email, status: 'pending', expiresAt: { gt: new Date() } },
      include: {
        site: { select: { id: true, name: true, address: true } },
        invitedBy: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return invitations
  })

  // Obtenir les sites partagés avec moi
  app.get('/api/shared-sites', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const memberships = await prisma.siteUser.findMany({
      where: { userId: user.id },
      include: {
        site: {
          include: { _count: { select: { folders: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
    return memberships.map((m) => ({ ...m.site, membershipRole: m.role }))
  })

  // Membres d'un site
  app.get('/api/sites/:siteId/members', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const { siteId } = request.params as { siteId: string }

    const site = await prisma.site.findUnique({ where: { id: siteId } })
    if (!site) return reply.status(404).send({ error: 'Site introuvable' })

    const owner = site.createdById
      ? await prisma.user.findUnique({
          where: { id: site.createdById },
          select: { id: true, email: true, name: true, role: true },
        })
      : null

    const members = await prisma.siteUser.findMany({
      where: { siteId },
      include: { user: { select: { id: true, email: true, name: true, role: true } } },
      orderBy: { createdAt: 'asc' },
    })

    return {
      owner: owner ? { ...owner, membershipRole: 'admin' } : null,
      members: members.map((m) => ({ ...m.user, membershipRole: m.role })),
    }
  })

  // Retirer un membre
  app.delete('/api/sites/:siteId/members/:userId', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const { siteId, userId } = request.params as { siteId: string; userId: string }
    const site = await prisma.site.findUnique({ where: { id: siteId } })
    if (!site) return reply.status(404).send({ error: 'Site introuvable' })

    if (site.createdById !== user.id) {
      return reply.status(403).send({ error: 'Seul le propriétaire peut retirer des membres' })
    }

    try {
      await prisma.siteUser.delete({
        where: { siteId_userId: { siteId, userId } },
      })
      return reply.status(204).send()
    } catch {
      return reply.status(404).send({ error: 'Membre introuvable' })
    }
  })
}
