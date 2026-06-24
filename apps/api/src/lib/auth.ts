import { createHash, randomUUID } from 'node:crypto'

export function hashPassword(password: string): string {
  const salt = createHash('sha256').update(randomUUID()).digest('hex').slice(0, 16)
  const hash = createHash('sha256').update(salt + password).digest('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  const computed = createHash('sha256').update(salt + password).digest('hex')
  return computed === hash
}
