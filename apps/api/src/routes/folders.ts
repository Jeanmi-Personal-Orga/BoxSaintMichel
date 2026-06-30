import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { hashPassword, verifyPassword } from '../lib/auth.js'
import type { FolderStatus } from '@prisma/client'

export async function folderRoutes(app: FastifyInstance) {
  app.get('/api/folders', async (request) => {
    const { siteId, status } = request.query as { siteId?: string; status?: FolderStatus }
    return prisma.folder.findMany({
      where: { ...(siteId ? { siteId } : {}), ...(status ? { status } : {}) },
      include: {
        site: true,
        _count: { select: { leases: true } },
        leases: { include: { tenant: true }, orderBy: { createdAt: 'desc' } },
      },
      orderBy: { name: 'asc' },
    })
  })

  app.get('/api/folders/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const folder = await prisma.folder.findUnique({
      where: { id },
      include: { site: true, leases: { include: { tenant: true }, orderBy: { createdAt: 'desc' } } },
    })
    if (!folder) return reply.status(404).send({ error: 'Dossier introuvable' })
    return folder
  })

  app.post('/api/folders', async (request, reply) => {
    const { name, siteId, photo, status } = request.body as { name: string; siteId: string; photo?: string; status?: FolderStatus }
    const folder = await prisma.folder.create({ data: { name, siteId, photo, status } })
    return reply.status(201).send(folder)
  })

  app.put('/api/folders/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const data = request.body as { name?: string; photo?: string; status?: FolderStatus }
    try {
      const folder = await prisma.folder.update({ where: { id }, data: data as any })
      return folder
    } catch {
      return reply.status(404).send({ error: 'Dossier introuvable' })
    }
  })

  app.delete('/api/folders/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      await prisma.folder.delete({ where: { id } })
      return reply.status(204).send()
    } catch {
      return reply.status(404).send({ error: 'Dossier introuvable' })
    }
  })

  app.post('/api/folders/:id/code', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { code } = request.body as { code: string }
    const folder = await prisma.folder.findUnique({ where: { id } })
    if (!folder) return reply.status(404).send({ error: 'Dossier introuvable' })
    const hashed = hashPassword(code)
    await prisma.folder.update({ where: { id }, data: { accessCode: hashed } })
    return { message: 'Code d\'accès mis à jour' }
  })

  app.post('/api/folders/:id/verify-code', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { code } = request.body as { code: string }
    const folder = await prisma.folder.findUnique({ where: { id } })
    if (!folder || !folder.accessCode) return reply.status(404).send({ error: 'Pas de code défini' })
    const valid = verifyPassword(code, folder.accessCode)
    if (!valid) return reply.status(401).send({ error: 'Code invalide' })
    return { valid: true }
  })
}
