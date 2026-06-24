import Fastify from 'fastify'
import { closeWithGrace } from 'close-with-grace'

const app = Fastify({ logger: true })

app.get('/api/health', async () => ({ status: 'ok' }))

const start = async () => {
  await app.listen({ port: 3000, host: '0.0.0.0' })
}

closeWithGrace({ delay: 500 }, async ({ signal, err }) => {
  if (err) app.log.error(err)
  await app.close()
})

start()
