import { fileURLToPath } from 'node:url';

const isProduction = process.env.NODE_ENV === 'production';

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (isProduction) throw new Error('JWT_SECRET est obligatoire en production.');
  return 'dev-only-jwt-secret-not-for-production';
}

/** Clé AES-256 (32 octets, en base64) des données chiffrées : codes d'accès, plus tard pièces et RIB. */
function encryptionKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (raw) {
    const key = Buffer.from(raw, 'base64');
    if (key.length !== 32)
      throw new Error('ENCRYPTION_KEY doit faire 32 octets, encodés en base64.');
    return key;
  }
  if (isProduction) throw new Error('ENCRYPTION_KEY est obligatoire en production.');
  return Buffer.alloc(32, 'loumybox-dev-only');
}

/**
 * Service d'envoi des emails. En développement : Mailpit, sans authentification. En production :
 * le service SMTP choisi (tâche #5), obligatoire, avec identifiants et TLS.
 */
function smtp() {
  const host = process.env.SMTP_HOST;
  if (!host && isProduction) throw new Error('SMTP_HOST est obligatoire en production.');
  const port = Number(process.env.SMTP_PORT ?? (isProduction ? 587 : 1025));
  const user = process.env.SMTP_USER || null;
  const dkimKey = process.env.DKIM_PRIVATE_KEY;
  return {
    host: host ?? 'localhost',
    port,
    /** TLS dès la connexion (port 465) ; sinon STARTTLS, exigé dès qu'il y a des identifiants. */
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
    auth: user ? { user, pass: process.env.SMTP_PASSWORD ?? '' } : null,
    from: process.env.MAIL_FROM ?? 'Loumybox <no-reply@loumybox.fr>',
    /**
     * Signature DKIM par l'API, si le service ne signe pas lui-même. Clé PEM, retours à la ligne
     * écrits « \n » dans la variable.
     */
    dkim: dkimKey
      ? {
          domainName: process.env.DKIM_DOMAIN ?? 'loumybox.fr',
          keySelector: process.env.DKIM_SELECTOR ?? 'loumybox',
          privateKey: dkimKey.replace(/\\n/g, '\n'),
        }
      : null,
  };
}

/** Configuration lue dans les variables d'environnement, avec les valeurs de développement par défaut. */
export const config = {
  port: Number(process.env.PORT ?? 4000),
  host: process.env.HOST ?? '0.0.0.0',
  // En développement : le site (3000) et l'app mobile ouverte dans le navigateur (8081).
  // Les apps iOS et Android ne sont pas concernées : CORS ne s'applique qu'aux navigateurs.
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000,http://localhost:8081').split(','),
  /**
   * Relais dont on croit l'en-tête X-Forwarded-For : Traefik, le site Next, le tunnel, tous sur
   * le réseau privé. L'adresse du visiteur est alors la première adresse publique en partant de
   * la droite : un visiteur ne peut pas la falsifier en envoyant son propre en-tête.
   */
  trustProxy: process.env.TRUST_PROXY ?? 'loopback,uniquelocal',
  jwtSecret: jwtSecret(),
  encryptionKey: encryptionKey(),
  /** Dossier des fichiers (volume persistant en production) ; apps/api/data/files en développement. */
  filesDir: process.env.FILES_DIR ?? fileURLToPath(new URL('../data/files', import.meta.url)),
  /** Adresse du site, pour les liens envoyés par email. */
  webUrl: process.env.WEB_URL ?? 'http://localhost:3000',
  /**
   * Adresse de l'espace de gestion (app.loumybox.fr, W22), pour les liens qui y mènent. Par
   * défaut la même que le site : un seul domaine.
   */
  appUrl: process.env.APP_URL ?? process.env.WEB_URL ?? 'http://localhost:3000',
  smtp: smtp(),
  /** Domaine des adresses dédiées des sociétés : « abcsci@loumybox.fr ». */
  inboundEmailDomain: process.env.INBOUND_EMAIL_DOMAIN ?? 'loumybox.fr',
  /**
   * Secret partagé avec le service qui reçoit les emails (en-tête `x-loumybox-secret`). Sans lui,
   * en production, la réception est fermée.
   */
  inboundWebhookSecret:
    process.env.INBOUND_WEBHOOK_SECRET ?? (isProduction ? null : 'dev-only-inbound-secret'),
  /** Invitation à rejoindre une société : 7 jours (modèle de données). */
  invitationTtlDays: 7,
  /** Lien « mot de passe oublié » : une heure. */
  passwordResetTtlMinutes: 60,
  /** Jeton d'accès : 15 minutes (spécification de l'API). */
  accessTokenTtlSeconds: 15 * 60,
  /** Jeton de renouvellement : 30 jours (spécification de l'API). */
  refreshTokenTtlDays: 30,
};
