const isProduction = process.env.NODE_ENV === 'production';

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (isProduction) throw new Error('JWT_SECRET est obligatoire en production.');
  return 'dev-only-jwt-secret-not-for-production';
}

/** Configuration lue dans les variables d'environnement, avec les valeurs de développement par défaut. */
export const config = {
  port: Number(process.env.PORT ?? 4000),
  host: process.env.HOST ?? '0.0.0.0',
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(','),
  jwtSecret: jwtSecret(),
  /** Adresse du site, pour les liens envoyés par email. */
  webUrl: process.env.WEB_URL ?? 'http://localhost:3000',
  smtp: {
    host: process.env.SMTP_HOST ?? 'localhost',
    port: Number(process.env.SMTP_PORT ?? 1025),
    from: process.env.MAIL_FROM ?? 'Loumybox <no-reply@loumybox.fr>',
  },
  /** Invitation à rejoindre une société : 7 jours (modèle de données). */
  invitationTtlDays: 7,
  /** Jeton d'accès : 15 minutes (spécification de l'API). */
  accessTokenTtlSeconds: 15 * 60,
  /** Jeton de renouvellement : 30 jours (spécification de l'API). */
  refreshTokenTtlDays: 30,
};
