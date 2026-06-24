import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'

export async function tenantRoutes(app: FastifyInstance) {
  app.get('/api/tenants', async () => {
    return prisma.tenant.findMany({
      include: { _count: { select: { leases: true } } },
      orderBy: { lastName: 'asc' },
    })
  })

  app.get('/api/tenants/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: { leases: { include: { folder: { include: { site: true } } } } },
    })
    if (!tenant) return reply.status(404).send({ error: 'Locataire introuvable' })
    return tenant
  })

  app.post('/api/tenants', async (request, reply) => {
    const { firstName, lastName, phone, email } = request.body as {
      firstName: string; lastName: string; phone?: string; email?: string
    }
    const tenant = await prisma.tenant.create({ data: { firstName, lastName, phone, email } })
    return reply.status(201).send(tenant)
  })

  app.put('/api/tenants/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const data = request.body as { firstName?: string; lastName?: string; phone?: string; email?: string }
    try {
      const tenant = await prisma.tenant.update({ where: { id }, data })
      return tenant
    } catch {
      return reply.status(404).send({ error: 'Locataire introuvable' })
    }
  })

  app.delete('/api/tenants/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      await prisma.tenant.delete({ where: { id } })
      return reply.status(204).send()
    } catch {
      return reply.status(404).send({ error: 'Locataire introuvable' })
    }
  })
}
