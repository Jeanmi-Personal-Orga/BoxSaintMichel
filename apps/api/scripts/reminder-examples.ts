/**
 * Génère les exemples de relances (niveaux 1, 2 et 3) de docs/exemples/paiements/emails, avec le
 * code réel et des données fictives, au format .eml tel qu'il partirait par SMTP.
 * node scripts/reminder-examples.ts
 */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createTransport } from 'nodemailer';
import { reminderEmail } from '../src/emails/reminders.ts';

const out = (name: string) =>
  fileURLToPath(new URL(`../../../docs/exemples/paiements/emails/${name}`, import.meta.url));
const transport = createTransport({ streamTransport: true, buffer: true, newline: 'unix' });

for (const level of [1, 2, 3] as const) {
  const { fromName, ...message } = reminderEmail({
    to: 'thomas.leroy@demo.loumybox.fr',
    level,
    tenantFirstName: 'Thomas',
    company: { name: 'ABCSCI', email: 'abcsci@loumybox.fr', address: null },
    unitReference: 'A03',
    paymentReference: 'LBX-A03',
    payment: {
      kind: 'RENT',
      period: new Date('2027-01-01T00:00:00Z'),
      dueDate: new Date('2027-01-05T00:00:00Z'),
      remainingCents: 8500,
    },
  });
  const info = await transport.sendMail({
    ...message,
    from: { name: fromName!, address: 'no-reply@loumybox.fr' },
    date: new Date(`2027-0${level === 3 ? 2 : 1}-${{ 1: 10, 2: 20, 3: '04' }[level]}T08:00:00Z`),
  });
  await writeFile(out(`relance-niveau-${level}.eml`), info.message as Buffer);
  console.log(`relance-niveau-${level}.eml : ${message.subject}`);
}
