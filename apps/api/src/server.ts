import { PrismaClient } from '@prisma/client';
import { buildApp } from './app.ts';
import { config } from './config.ts';

const prisma = new PrismaClient();
const app = buildApp({
  pingDatabase: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
});

const shutdown = async () => {
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: config.port, host: config.host });
