import type { FastifyRequest, FastifyReply } from 'fastify'

export type JwtUser = { id: string; email: string; role: string }

export async function verifyAuth(request: FastifyRequest, reply: FastifyReply): Promise<JwtUser> {
  const token = request.headers.authorization?.replace('Bearer ', '')
  if (!token) {
    return reply.status(401).send({ error: 'Authentification requise' })
  }
  try {
    return request.server.jwt.verify(token) as JwtUser
  } catch {
    return reply.status(401).send({ error: 'Token invalide' })
  }
}
