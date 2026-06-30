import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { hashPassword, verifyPassword } from '../lib/auth.js'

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

  app.put('/api/leases/:id/pdf', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { pdf } = request.body as { pdf: string }
    try {
      await prisma.lease.update({ where: { id }, data: { leasePdf: pdf } })
      return { message: 'PDF mis à jour' }
    } catch {
      return reply.status(404).send({ error: 'Bail introuvable' })
    }
  })

  app.put('/api/leases/:id/photos', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { photos } = request.body as { photos: string[] }
    try {
      await prisma.lease.update({ where: { id }, data: { photos } })
      return { message: 'Photos mises à jour' }
    } catch {
      return reply.status(404).send({ error: 'Bail introuvable' })
    }
  })

  app.post('/api/leases/:id/pdf-code', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { code } = request.body as { code: string }
    if (!/^\d{6}$/.test(code)) return reply.status(400).send({ error: 'Le code doit contenir exactement 6 chiffres' })
    try {
      const pdfCode = hashPassword(code)
      await prisma.lease.update({ where: { id }, data: { pdfCode } })
      return { message: 'Code PDF mis à jour' }
    } catch {
      return reply.status(404).send({ error: 'Bail introuvable' })
    }
  })

  app.post('/api/leases/:id/verify-pdf-code', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { code } = request.body as { code: string }
    if (!/^\d{6}$/.test(code)) return reply.status(400).send({ error: 'Le code doit contenir exactement 6 chiffres' })
    const lease = await prisma.lease.findUnique({ where: { id } })
    if (!lease) return reply.status(404).send({ error: 'Bail introuvable' })
    if (!lease.pdfCode) return reply.status(404).send({ error: 'Aucun PDF protégé' })
    if (!verifyPassword(code, lease.pdfCode)) return reply.status(401).send({ error: 'Code invalide' })
    return { pdfs: lease.pdfs || [] }
  })

  app.delete('/api/leases/:id/pdf-code', async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      await prisma.lease.update({ where: { id }, data: { pdfCode: null } })
      return { message: 'Protection PDF retirée' }
    } catch {
      return reply.status(404).send({ error: 'Bail introuvable' })
    }
  })

  app.put('/api/leases/:id/pdfs', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { pdfs } = request.body as { pdfs: { name: string; data: string }[] }
    try {
      await prisma.lease.update({ where: { id }, data: { pdfs: pdfs as any } })
      return { message: 'PDFs mis à jour' }
    } catch {
      return reply.status(404).send({ error: 'Bail introuvable' })
    }
  })
}
