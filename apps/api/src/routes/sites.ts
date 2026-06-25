import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'
import type { PropertyType } from '@prisma/client'

export async function siteRoutes(app: FastifyInstance) {
  app.get('/api/sites', async () => {
    return prisma.site.findMany({
      include: { _count: { select: { folders: true } } },
      orderBy: { createdAt: 'desc' },
    })
  })

  app.get('/api/sites/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const site = await prisma.site.findUnique({
      where: { id },
      include: {
        folders: {
          include: {
            _count: { select: { leases: true } },
            leases: { include: { tenant: true }, orderBy: { createdAt: 'desc' }, take: 1 },
          },
          orderBy: { name: 'asc' },
        },
      },
    })
    if (!site) return reply.status(404).send({ error: 'Site introuvable' })
    return site
  })

  app.post('/api/sites', async (request, reply) => {
    const { name, address, photo, type } = request.body as {
      name: string; address?: string; photo?: string; type?: PropertyType
    }
    const site = await prisma.site.create({ data: { name, address, photo, type } })
    return reply.status(201).send(site)
  })

  app.put('/api/sites/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { name, address, photo, type } = request.body as {
      name?: string; address?: string; photo?: string; type?: PropertyType
    }
    try {
      const site = await prisma.site.update({ where: { id }, data: { name, address, photo, type } })
      return site
    } catch {
      return reply.status(404).send({ error: 'Site introuvable' })
    }
  })

  app.delete('/api/sites/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      await prisma.site.delete({ where: { id } })
      return reply.status(204).send()
    } catch {
      return reply.status(404).send({ error: 'Site introuvable' })
    }
  })
}
