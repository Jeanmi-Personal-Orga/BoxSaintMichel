import { createTransport } from 'nodemailer';
import { config } from '../config.ts';

export type MailMessage = { to: string; subject: string; text: string; html: string };

/** Envoi d'emails. Injecté dans l'application : les tests utilisent une boîte en mémoire. */
export type Mailer = { send(message: MailMessage): Promise<void> };

/** SMTP : Mailpit en développement ; service d'envoi externe en production (tâche E1). */
export function createSmtpMailer(): Mailer {
  const transport = createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
  });
  return {
    async send(message) {
      await transport.sendMail({ from: config.smtp.from, ...message });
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
