import { createHash, randomBytes } from 'node:crypto';

/** Jeton opaque (renouvellement, invitation) : 256 bits aléatoires. Seul son haché est stocké. */
export const newSecretToken = () => randomBytes(32).toString('base64url');

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
