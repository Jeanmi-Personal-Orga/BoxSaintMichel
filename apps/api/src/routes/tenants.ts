import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { hashPassword, verifyPassword } from '../lib/auth.js'
import { encrypt, decrypt } from '../lib/encryption.js'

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

  app.post('/api/tenants/:id/rib', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { code, rib } = request.body as { code: string; rib: string }
    if (!/^\d{6}$/.test(code)) return reply.status(400).send({ error: 'Le code doit contenir exactement 6 chiffres' })
    const tenant = await prisma.tenant.findUnique({ where: { id } })
    if (!tenant) return reply.status(404).send({ error: 'Locataire introuvable' })
    const { encrypted, iv } = encrypt(rib)
    const ribCode = hashPassword(code)
    await prisma.tenant.update({ where: { id }, data: { ribEncrypted: encrypted, ribIv: iv, ribCode } })
    return { message: 'RIB mis à jour' }
  })

  app.post('/api/tenants/:id/verify-rib', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { code } = request.body as { code: string }
    if (!/^\d{6}$/.test(code)) return reply.status(400).send({ error: 'Le code doit contenir exactement 6 chiffres' })
    const tenant = await prisma.tenant.findUnique({ where: { id } })
    if (!tenant) return reply.status(404).send({ error: 'Locataire introuvable' })
    if (!tenant.ribCode || !tenant.ribEncrypted || !tenant.ribIv) {
      return reply.status(404).send({ error: 'Aucun RIB enregistré' })
    }
    if (!verifyPassword(code, tenant.ribCode)) {
      return reply.status(401).send({ error: 'Code invalide' })
    }
    const rib = decrypt(tenant.ribEncrypted, tenant.ribIv)
    return { rib }
  })
}
