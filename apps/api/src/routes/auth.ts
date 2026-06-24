import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { verifyPassword } from '../lib/auth.js'

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/login', async (request, reply) => {
    const { email, password } = request.body as { email: string; password: string }

    const user = await prisma.user.findUnique({ where: { email } })
    if (!user || !user.password || !verifyPassword(password, user.password)) {
      return reply.status(401).send({ error: 'Email ou mot de passe invalide' })
    }

    const token = app.jwt.sign({ id: user.id, email: user.email, role: user.role })
    return { token, user: { id: user.id, email: user.email, name: user.name, role: user.role } }
  })

  app.get('/api/auth/me', async (request, reply) => {
    try {
      const token = request.headers.authorization?.replace('Bearer ', '')
      if (!token) throw new Error()
      const decoded = app.jwt.verify(token) as { id: string }
      const user = await prisma.user.findUnique({ where: { id: decoded.id } })
      if (!user) throw new Error()
      return { id: user.id, email: user.email, name: user.name, role: user.role }
    } catch {
      return reply.status(401).send({ error: 'Unauthorized' })
    }
  })
}
