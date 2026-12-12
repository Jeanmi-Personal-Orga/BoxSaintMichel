/**
 * Aperçu des emails : envoie un exemple de chaque modèle par le vrai transport SMTP (Mailpit en
 * local, http://localhost:8025), avec la mise en page commune. Données de la démo (ABCSCI).
 *
 *   docker compose exec -w /app/apps/api api npm run emails:apercu [-- adresse@exemple.fr]
 */
import { accessCodeEmail } from '../src/emails/access-code.ts';
import { createSmtpMailer, type MailMessage } from '../src/emails/mailer.ts';
import { invitationEmail } from '../src/emails/invitation.ts';
import { passwordResetEmail } from '../src/emails/password.ts';
import {
  applicationAcceptedEmail,
  applicationReceivedEmail,
  applicationRejectedEmail,
  documentRequestedEmail,
  leaseSignedEmail,
} from '../src/emails/applications.ts';
import {
  tenantDocumentEmail,
  tenantDocumentRejectedEmail,
  tenantInvitationEmail,
  tenantMessageEmail,
} from '../src/emails/portal.ts';
import { receiptEmail } from '../src/emails/receipts.ts';
import { reminderEmail } from '../src/emails/reminders.ts';
import { visitConfirmedEmail, visitReminderEmail } from '../src/emails/visits.ts';
import { renderReceipt, type ReceiptData } from '../src/payments/receipt.ts';

const to = process.argv[2] ?? 'apercu@demo.loumybox.fr';
const web = 'http://localhost:3000';
const company = {
  name: 'ABCSCI',
  email: 'proprietaire@demo.loumybox.fr',
  address: '4 place de la Mairie, 35000 Rennes',
};
const visit = {
  to,
  startsAt: new Date('2027-01-14T09:00:00Z'),
  siteName: 'Les Box du Moulin',
  link: `${web}/espace`,
  companyName: 'ABCSCI',
};

const receipt: ReceiptData = {
  kind: 'RENT_RECEIPT',
  number: 'Q-2026-0001',
  issuedAt: new Date('2026-12-11T10:00:00Z'),
  company: { name: 'ABCSCI', legalForm: 'SCI', siret: null, address: company.address },
  tenant: { firstName: 'Thomas', lastName: 'Leroy', address: null },
  unit: {
    reference: 'A03',
    siteName: 'Les Box du Moulin',
    siteAddress: '12 rue du Moulin, 35000 Rennes',
  },
  payment: {
    paymentKind: 'RENT',
    period: new Date('2026-12-01T00:00:00Z'),
    amountDueCents: 6500,
    amountPaidCents: 6500,
    paidAt: new Date('2026-12-05T00:00:00Z'),
    method: 'TRANSFER',
  },
};
const late = (level: 1 | 2 | 3) =>
  reminderEmail({
    to,
    level,
    tenantFirstName: 'Thomas',
    company,
    unitReference: 'A03',
    paymentReference: 'LBX-A03',
    payment: {
      kind: 'RENT',
      period: new Date('2026-12-01T00:00:00Z'),
      dueDate: new Date('2026-12-01T00:00:00Z'),
      remainingCents: 6500,
    },
  });

const messages: MailMessage[] = [
  invitationEmail({
    to,
    companyName: 'ABCSCI',
    inviterName: 'Claire Martin',
    role: 'PARTNER',
    link: `${web}/invitations/exemple`,
    validDays: 7,
  }),
  passwordResetEmail({
    to,
    firstName: 'Claire',
    link: `${web}/mot-de-passe/exemple`,
    validMinutes: 60,
  }),
  applicationReceivedEmail({
    to,
    unitReference: 'A08',
    siteName: 'Les Box du Moulin',
    candidateName: 'Lucas Moreau',
    expiresAt: new Date('2026-12-18T00:00:00Z'),
    link: `${web}/gestion`,
  }),
  applicationAcceptedEmail({
    to,
    unitReference: 'A08',
    companyName: 'ABCSCI',
    paymentReference: 'LBX-A08',
    leaseLink: `${web}/espace/bail/exemple`,
  }),
  applicationRejectedEmail({
    to,
    companyName: 'ABCSCI',
    unitReference: 'A08',
    siteName: 'Les Box du Moulin',
    siteLink: `${web}/sites/les-box-du-moulin`,
  }),
  documentRequestedEmail({
    to,
    companyName: 'ABCSCI',
    unitReference: 'A08',
    siteName: 'Les Box du Moulin',
    documentLabel: 'Pièce d’identité',
    reasonLabel: 'Illisible',
    message: 'Le recto est flou, merci de renvoyer une photo nette.',
    dueAt: new Date('2026-12-18T00:00:00Z'),
    link: `${web}/espace`,
  }),
  leaseSignedEmail({
    to,
    unitReference: 'A08',
    siteName: 'Les Box du Moulin',
    tenantName: 'Lucas Moreau',
    link: `${web}/gestion`,
  }),
  tenantInvitationEmail({
    to,
    companyName: 'ABCSCI',
    firstName: 'Thomas',
    units: ['A03'],
    link: `${web}/invitation-locataire/exemple`,
  }),
  receiptEmail({ to, data: receipt, pdf: await renderReceipt(receipt) }),
  ...[false, true].map((changed) =>
    accessCodeEmail({
      to,
      companyName: 'ABCSCI',
      firstName: 'Sophie',
      unitReference: 'A07',
      siteName: 'Les Box du Moulin',
      siteAddress: '12 rue du Moulin, 35000 Rennes',
      code: '2580#',
      changed,
      link: `${web}/espace`,
    }),
  ),
  tenantDocumentEmail({
    to,
    tenantName: 'Sophie Bernard',
    unitReference: 'A07',
    documentLabel: 'Attestation d’assurance',
    validUntil: new Date('2027-12-31T00:00:00.000Z'),
    link: `${web}/gestion/exemple/box/exemple`,
  }),
  tenantDocumentRejectedEmail({
    to,
    companyName: 'ABCSCI',
    firstName: 'Sophie',
    unitReference: 'A07',
    documentLabel: 'Attestation d’assurance',
    message: 'Le nom de l’assuré ne correspond pas au bail.',
    link: `${web}/espace/documents`,
  }),
  late(1),
  late(2),
  late(3),
  visitConfirmedEmail({
    ...visit,
    address: '12 rue du Moulin, 35000 Rennes',
    instructions: 'Sonnez au portail, je vous ouvre.',
  }),
  visitReminderEmail({ ...visit, address: '12 rue du Moulin, 35000 Rennes', instructions: null }),
  tenantMessageEmail({
    to,
    replyTo: 'thomas.leroy@demo.loumybox.fr',
    tenantName: 'Thomas Leroy',
    unitReference: 'A03',
    subject: 'Badge du portail',
    body: 'Bonjour,\n\nLe badge du portail ne fonctionne plus depuis ce matin.\n\nMerci,\nThomas',
    link: `${web}/gestion`,
  }),
];

const mailer = createSmtpMailer();
for (const message of messages) {
  await mailer.send(message);
  console.log(`✓ ${message.subject}`);
}
console.log(`${messages.length} emails envoyés à ${to}`);
process.exit(0);
