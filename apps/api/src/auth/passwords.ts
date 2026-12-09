import { hash, verify } from '@node-rs/argon2';

// Argon2id avec les réglages par défaut de @node-rs/argon2 (19 Mio, 2 passes) : recommandation OWASP.
export const hashPassword = (password: string) => hash(password);

/** Faux haché, vérifié quand l'email est inconnu : la réponse prend le même temps (pas d'indice). */
const DUMMY_HASH = await hash('loumybox-dummy-password');

export async function verifyPassword(passwordHash: string | null, password: string) {
  try {
    return await verify(passwordHash ?? DUMMY_HASH, password).then(
      (ok) => ok && passwordHash !== null,
    );
  } catch {
    // Haché illisible (compte sans mot de passe) : refus.
    return false;
  }
}
