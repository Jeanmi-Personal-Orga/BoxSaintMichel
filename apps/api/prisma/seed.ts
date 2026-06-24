import { PrismaClient, Role } from '@prisma/client'
import { createHash, randomUUID } from 'node:crypto'

const prisma = new PrismaClient()

function hashPassword(password: string): string {
  const salt = createHash('sha256').update(randomUUID()).digest('hex').slice(0, 16)
  const hash = createHash('sha256').update(salt + password).digest('hex')
  return `${salt}:${hash}`
}

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@admin.fr'
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin1234'

  const existing = await prisma.user.findUnique({ where: { email: adminEmail } })
  if (existing) {
    console.log('Admin user already exists, skipping seed.')
    return
  }

  await prisma.user.create({
    data: {
      email: adminEmail,
      password: hashPassword(adminPassword),
      name: 'Administrateur',
      role: Role.admin,
    },
  })

  console.log(`Admin user created: ${adminEmail}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
