import type { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { hashPassword } from '../lib/auth.js'

export async function userRoutes(app: FastifyInstance, _opts: FastifyPluginOptions) {
  app.addHook('onRequest', async (request, reply) => {
    try {
      const token = request.headers.authorization?.replace('Bearer ', '')
      if (!token) throw new Error()
      const decoded = app.jwt.verify(token) as { role: string }
      if (decoded.role !== 'admin') throw new Error()
    } catch {
      return reply.status(401).send({ error: 'Accès réservé aux administrateurs' })
    }
  })

  app.get('/api/users', async () => {
    return prisma.user.findMany({
      select: { id: true, email: true, name: true, role: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    })
  })

  app.post('/api/users', async (request, reply) => {
    const { email, password, name, role } = request.body as {
      email: string; password: string; name?: string; role?: string
    }
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) return reply.status(409).send({ error: 'Cet email est déjà utilisé' })

    const user = await prisma.user.create({
      data: {
        email,
        password: hashPassword(password),
        name: name || email.split('@')[0],
        role: (role as any) || 'manager',
      },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    })
    return reply.status(201).send(user)
  })

  app.put('/api/users/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { email, password, name, role } = request.body as {
      email?: string; password?: string; name?: string; role?: string
    }
    const data: any = {}
    if (email) data.email = email
    if (name) data.name = name
    if (role) data.role = role
    if (password) data.password = hashPassword(password)

    try {
      const user = await prisma.user.update({
        where: { id },
        data,
        select: { id: true, email: true, name: true, role: true, createdAt: true },
      })
      return user
    } catch {
      return reply.status(404).send({ error: 'Utilisateur introuvable' })
    }
  })

  app.delete('/api/users/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      await prisma.user.delete({ where: { id } })
      return reply.status(204).send()
    } catch {
      return reply.status(404).send({ error: 'Utilisateur introuvable' })
    }
  })
}
