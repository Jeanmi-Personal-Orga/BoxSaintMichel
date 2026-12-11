import { createTransport } from 'nodemailer';
import type SMTPPool from 'nodemailer/lib/smtp-pool/index.js';
import { config } from '../config.ts';
import { withLayout } from './layout.ts';

export type MailAttachment = { filename: string; content: Buffer; contentType: string };
export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Nom affiché de l'expéditeur, l'adresse restant celle de Loumybox : « ABCSCI via Loumybox ». */
  fromName?: string;
  /** Les réponses vont à la société, pas à l'adresse d'envoi de Loumybox. */
  replyTo?: string;
  attachments?: MailAttachment[];
  /** Écrit par une personne (propriétaire, locataire) : pas marqué comme email automatique. */
  personal?: boolean;
};

/** Adresse seule de l'expéditeur configuré (« Loumybox <no-reply@…> » → « no-reply@… »). */
export const senderAddress = (from: string) => from.match(/<([^>]+)>/)?.[1] ?? from.trim();

/** Envoi d'emails. Injecté dans l'application : les tests utilisent une boîte en mémoire. */
export type Mailer = { send(message: MailMessage): Promise<void> };

type SmtpConfig = typeof config.smtp;

/** Options du transport SMTP, tirées de la configuration (testées à part). */
export function smtpOptions(smtp: SmtpConfig): SMTPPool.Options {
  return {
    pool: true,
    maxConnections: 3,
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    // Avec des identifiants, jamais en clair : STARTTLS exigé si la connexion n'est pas déjà en TLS.
    requireTLS: Boolean(smtp.auth) && !smtp.secure,
    ...(smtp.auth ? { auth: smtp.auth } : {}),
    ...(smtp.dkim ? { dkim: smtp.dkim } : {}),
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  };
}

/** SMTP : Mailpit en développement ; service d'envoi choisi en production. */
export function createSmtpMailer(): Mailer {
  const transport = createTransport(smtpOptions(config.smtp));
  return {
    async send(message) {
      const { fromName, personal, ...mail } = withLayout(message, { webUrl: config.webUrl });
      const from = fromName
        ? { name: fromName, address: senderAddress(config.smtp.from) }
        : config.smtp.from;
      await transport.sendMail({
        from,
        ...mail,
        // Email automatique : les répondeurs (« absent du bureau ») ne répondent pas.
        ...(personal ? {} : { headers: { 'Auto-Submitted': 'auto-generated' } }),
      });
    },
  };
}

/** Boîte en mémoire pour les tests. */
export function createMemoryMailer(): Mailer & { sent: MailMessage[] } {
  const sent: MailMessage[] = [];
  return {
    sent,
    async send(message) {
      sent.push(message);
    },
  };
}
