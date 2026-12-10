import { createTransport } from 'nodemailer';
import { config } from '../config.ts';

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
};

/** Adresse seule de l'expéditeur configuré (« Loumybox <no-reply@…> » → « no-reply@… »). */
export const senderAddress = (from: string) => from.match(/<([^>]+)>/)?.[1] ?? from.trim();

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
    async send({ fromName, ...message }) {
      const from = fromName
        ? { name: fromName, address: senderAddress(config.smtp.from) }
        : config.smtp.from;
      await transport.sendMail({ from, ...message });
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
