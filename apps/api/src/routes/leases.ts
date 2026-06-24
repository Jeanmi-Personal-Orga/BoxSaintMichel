import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'

export async function leaseRoutes(app: FastifyInstance) {
  app.get('/api/leases', async (request) => {
    const { status, siteId } = request.query as { status?: string; siteId?: string }
    const where: any = {}
    if (siteId) where.folder = { siteId }
    if (status === 'active') where.endDate = null
    else if (status === 'ended') where.endDate = { not: null }

    return prisma.lease.findMany({
      where,
      include: { folder: { include: { site: true } }, tenant: true },
      orderBy: { startDate: 'desc' },
    })
  })

  app.get('/api/leases/rented', async () => {
    return prisma.lease.findMany({
      where: { endDate: null },
      include: {
        folder: { include: { site: true } },
        tenant: true,
      },
      orderBy: { startDate: 'desc' },
    })
  })

  app.get('/api/leases/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const lease = await prisma.lease.findUnique({
      where: { id },
      include: { folder: { include: { site: true } }, tenant: true },
    })
    if (!lease) return reply.status(404).send({ error: 'Bail introuvable' })
    return lease
  })

  app.post('/api/leases', async (request, reply) => {
    const { folderId, tenantId, startDate, endDate, rentAmount, depositAmount } = request.body as {
      folderId: string; tenantId: string; startDate: string; endDate?: string
      rentAmount: number; depositAmount: number
    }
    const lease = await prisma.lease.create({
      data: {
        folderId, tenantId,
        startDate: new Date(startDate),
        endDate: endDate ? new Date(endDate) : null,
        rentAmount, depositAmount,
      },
      include: { folder: true, tenant: true },
    })
    await prisma.folder.update({ where: { id: folderId }, data: { status: 'occupe' } })
    return reply.status(201).send(lease)
  })

  app.put('/api/leases/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const data = request.body as any
    if (data.startDate) data.startDate = new Date(data.startDate)
    if (data.endDate) data.endDate = data.endDate ? new Date(data.endDate) : null
    try {
      const lease = await prisma.lease.update({ where: { id }, data })
      return lease
    } catch {
      return reply.status(404).send({ error: 'Bail introuvable' })
    }
  })

  app.delete('/api/leases/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const lease = await prisma.lease.findUnique({ where: { id } })
    if (!lease) return reply.status(404).send({ error: 'Bail introuvable' })
    await prisma.lease.delete({ where: { id } })
    const activeLease = await prisma.lease.findFirst({ where: { folderId: lease.folderId, endDate: null } })
    if (!activeLease) {
      await prisma.folder.update({ where: { id: lease.folderId }, data: { status: 'libre' } })
    }
    return reply.status(204).send()
  })
}
