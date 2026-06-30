import Fastify from 'fastify'
import cors from '@fastify/cors'
import jwt from '@fastify/jwt'
import closeWithGrace from 'close-with-grace'
import { authRoutes } from './routes/auth.js'
import { siteRoutes } from './routes/sites.js'
import { folderRoutes } from './routes/folders.js'
import { tenantRoutes } from './routes/tenants.js'
import { leaseRoutes } from './routes/leases.js'
import { userRoutes } from './routes/users.js'
import { invitationRoutes } from './routes/invitations.js'

const app = Fastify({ logger: true })

await app.register(cors, { origin: true, credentials: true })
await app.register(jwt, { secret: process.env.JWT_SECRET || 'dev-secret-change-in-production' })

app.get('/api/health', async () => ({ status: 'ok' }))

await authRoutes(app)
await siteRoutes(app)
await folderRoutes(app)
await tenantRoutes(app)
await leaseRoutes(app)
await app.register(userRoutes)
await invitationRoutes(app)

const start = async () => {
  try {
    await app.listen({ port: Number(process.env.PORT) || 4000, host: '0.0.0.0' })
  } catch (err: unknown) {
    app.log.error(err)
    process.exit(1)
  }
}

closeWithGrace({ delay: 500 }, async (opts: { signal?: string; err?: Error }) => {
  if (opts.err) app.log.error(opts.err)
  await app.close()
})

start()
