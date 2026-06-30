import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { verifyAuth } from '../lib/jwt.js'
import type { PropertyType } from '@prisma/client'

export async function siteRoutes(app: FastifyInstance) {
  app.get('/api/sites', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const sites = await prisma.site.findMany({
      where: {
        OR: [
          { createdById: user.id },
          { members: { some: { userId: user.id } } },
        ],
      },
      include: { _count: { select: { folders: true } } },
      orderBy: { createdAt: 'desc' },
    })
    return sites
  })

  app.get('/api/sites/:id', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const { id } = request.params as { id: string }
    const site = await prisma.site.findFirst({
      where: {
        id,
        OR: [
          { createdById: user.id },
          { members: { some: { userId: user.id } } },
        ],
      },
      include: {
        folders: {
          include: {
            _count: { select: { leases: true } },
            leases: { include: { tenant: true }, orderBy: { createdAt: 'desc' } },
          },
          orderBy: { name: 'asc' },
        },
      },
    })
    if (!site) return reply.status(404).send({ error: 'Site introuvable' })
    return site
  })

  app.post('/api/sites', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const { name, address, photo, types } = request.body as {
      name: string; address?: string; photo?: string; types?: PropertyType[]
    }
    const site = await prisma.site.create({
      data: { name, address, photo, types: types || ['AUTRE'], createdById: user.id },
    })
    return reply.status(201).send(site)
  })

  app.put('/api/sites/:id', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const { id } = request.params as { id: string }
    const { name, address, photo, types } = request.body as {
      name?: string; address?: string; photo?: string; types?: PropertyType[]
    }

    const site = await prisma.site.findUnique({ where: { id } })
    if (!site) return reply.status(404).send({ error: 'Site introuvable' })

    const isOwner = site.createdById === user.id
    const isManager = await prisma.siteUser.findFirst({
      where: { siteId: id, userId: user.id, role: { in: ['admin', 'manager'] } },
    })
    if (!isOwner && !isManager) {
      return reply.status(403).send({ error: 'Vous n\'avez pas les droits pour modifier ce site' })
    }

    try {
      const updated = await prisma.site.update({ where: { id }, data: { name, address, photo, types } })
      return updated
    } catch {
      return reply.status(404).send({ error: 'Site introuvable' })
    }
  })

  app.delete('/api/sites/:id', async (request, reply) => {
    const user = await verifyAuth(request, reply)
    if (!user) return

    const { id } = request.params as { id: string }
    const site = await prisma.site.findUnique({ where: { id } })
    if (!site) return reply.status(404).send({ error: 'Site introuvable' })

    if (site.createdById !== user.id) {
      return reply.status(403).send({ error: 'Seul le propriétaire peut supprimer ce site' })
    }

    try {
      await prisma.site.delete({ where: { id } })
      return reply.status(204).send()
    } catch {
      return reply.status(404).send({ error: 'Site introuvable' })
    }
  })
}
