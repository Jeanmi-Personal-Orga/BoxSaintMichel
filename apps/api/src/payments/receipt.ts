import { fileURLToPath } from 'node:url';
import type { Prisma, PrismaClient } from '@prisma/client';
import PDFDocument from 'pdfkit';
import { parisToday } from '../dates.ts';
import { newFileKey, type FileStorage } from '../files/storage.ts';
import { deleteDocuments } from '../files/documents.ts';

// Quittances et reçus (document Paiements, « Quittances, reçus et dépôt de garantie »).

const font = (file: string) =>
  fileURLToPath(new URL(`../../assets/fonts/${file}`, import.meta.url));
/** Polices de la charte graphique : Cormorant Garamond pour les titres, Inter pour le texte. */
const FONTS = {
  title: font('CormorantGaramond-Regular.otf'),
  text: font('Inter-Regular.ttf'),
  strong: font('Inter-SemiBold.ttf'),
};
/** Couleurs de la charte graphique : bleu nuit, gris ardoise, filets, bleu pétrole. */
const INK = '#0F1B2D';
const MUTED = '#5B6676';
const RULE = '#E4E7EB';
const ACCENT = '#1F5F6B';

export type ReceiptKind = 'RENT_RECEIPT' | 'DEPOSIT_RECEIPT' | 'PARTIAL_RECEIPT';

export type ReceiptData = {
  kind: ReceiptKind;
  /** Quittance de loyer seulement : les reçus ne sont pas numérotés. */
  number: string | null;
  issuedAt: Date;
  company: { name: string; legalForm: string; siret: string | null; address: string | null };
  tenant: { firstName: string; lastName: string; address: string | null };
  unit: { reference: string; siteName: string; siteAddress: string };
  payment: {
    paymentKind: 'RENT' | 'DEPOSIT';
    period: Date | null;
    amountDueCents: number;
    amountPaidCents: number;
    paidAt: Date | null;
    method: 'CHECK' | 'CASH' | 'TRANSFER' | 'DIRECT_DEBIT' | null;
  };
};

/** Quittance si le loyer est soldé, reçu de dépôt si le dépôt l'est, reçu de paiement sinon. */
export function receiptKind(payment: {
  kind: 'RENT' | 'DEPOSIT';
  amountDueCents: number;
  amountPaidCents: number;
}): ReceiptKind {
  if (payment.amountPaidCents < payment.amountDueCents) return 'PARTIAL_RECEIPT';
  return payment.kind === 'RENT' ? 'RENT_RECEIPT' : 'DEPOSIT_RECEIPT';
}

export const RECEIPT_TITLES: Record<ReceiptKind, string> = {
  RENT_RECEIPT: 'Quittance de loyer',
  DEPOSIT_RECEIPT: 'Reçu de dépôt de garantie',
  PARTIAL_RECEIPT: 'Reçu de paiement',
};

const METHODS = {
  CHECK: 'chèque',
  CASH: 'espèces',
  TRANSFER: 'virement',
  DIRECT_DEBIT: 'prélèvement',
} as const;

const PARIS = 'Europe/Paris';
export const euros = (cents: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100);
/** Dates des colonnes `@db.Date` (minuit UTC) : affichées sans décalage. */
const longDate = (date: Date, timeZone = 'UTC') =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone })
    .format(date)
    .replace(/^1 /, '1er ');
export const monthLabel = (period: Date) =>
  new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    period,
  );
/** « du 1er au 31 décembre 2026 ». */
const periodRange = (period: Date) => {
  const last = new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth() + 1, 0));
  return `du 1er au ${longDate(last)}`;
};

/** Code de la société dans les numéros : lettres et chiffres de son nom, sans accents. */
export function companyCode(name: string) {
  const code = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return code.slice(0, 12) || 'LBX';
}

/**
 * Numéro suivant de la société pour l'année, sans trou : le compteur est incrémenté en une seule
 * instruction, et deux quittances émises en même temps reçoivent deux numéros qui se suivent.
 * À appeler dans la transaction qui enregistre le numéro sur l'échéance.
 */
export async function nextReceiptNumber(
  tx: Prisma.TransactionClient,
  company: { id: string; name: string },
  year: number,
) {
  const [row] = await tx.$queryRaw<{ lastNumber: number }[]>`
    INSERT INTO "ReceiptSequence" ("companyId", "year", "lastNumber")
    VALUES (${company.id}, ${year}, 1)
    ON CONFLICT ("companyId", "year")
    DO UPDATE SET "lastNumber" = "ReceiptSequence"."lastNumber" + 1
    RETURNING "lastNumber"`;
  return `${companyCode(company.name)}-${year}-${String(row!.lastNumber).padStart(4, '0')}`;
}

/** Phrase principale du document, selon son type. */
function statement(data: ReceiptData) {
  const company = data.company.name;
  const tenant = `${data.tenant.firstName} ${data.tenant.lastName}`;
  const { payment, unit } = data;
  const box = `du box ${unit.reference} (${unit.siteName})`;
  switch (data.kind) {
    case 'RENT_RECEIPT':
      return `${company}, bailleur, déclare avoir reçu de ${tenant} la somme de ${euros(payment.amountPaidCents)} au titre du loyer ${box} pour la période ${periodRange(payment.period!)}, et lui en donne quittance, sous réserve de tous ses droits.`;
    case 'DEPOSIT_RECEIPT':
      return `${company}, bailleur, déclare avoir reçu de ${tenant} la somme de ${euros(payment.amountPaidCents)} au titre du dépôt de garantie ${box}. Ce dépôt sera restitué selon les conditions du bail, déduction faite des sommes restant dues.`;
    case 'PARTIAL_RECEIPT': {
      const what =
        payment.paymentKind === 'RENT'
          ? `du loyer de ${monthLabel(payment.period!)}`
          : 'du dépôt de garantie';
      return `${company} déclare avoir reçu de ${tenant} la somme de ${euros(payment.amountPaidCents)} en paiement partiel ${what} ${box}. Reste dû : ${euros(payment.amountDueCents - payment.amountPaidCents)}. Ce reçu n’est pas une quittance : elle sera émise au paiement complet.`;
    }
  }
}

/** Le document en PDF (A4), aux couleurs et polices de la charte. */
export function renderReceipt(data: ReceiptData): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 64, bottom: 64, left: 64, right: 64 },
    info: {
      Title: data.number
        ? `${RECEIPT_TITLES[data.kind]} ${data.number}`
        : RECEIPT_TITLES[data.kind],
      Author: data.company.name,
      Creator: 'Loumybox',
    },
  });
  doc.registerFont('title', FONTS.title);
  doc.registerFont('text', FONTS.text);
  doc.registerFont('strong', FONTS.strong);
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const { company, tenant, unit, payment } = data;

  // En-tête : la société à gauche, le numéro et la date d'émission à droite.
  const top = doc.y;
  doc
    .font('title')
    .fontSize(22)
    .fillColor(INK)
    .text(company.name, left, top, { width: width / 2 });
  doc.font('text').fontSize(9).fillColor(MUTED);
  for (const line of [
    company.legalForm,
    company.address,
    company.siret && `SIRET ${company.siret}`,
  ]) {
    if (line) doc.text(line, { width: width / 2 });
  }
  const headerBottom = doc.y;
  doc.font('text').fontSize(9).fillColor(MUTED);
  if (data.number) {
    doc.text('N°', left + width / 2, top + 4, { width: width / 2, align: 'right' });
    doc
      .font('strong')
      .fontSize(11)
      .fillColor(INK)
      .text(data.number, { width: width / 2, align: 'right' });
  }
  doc
    .font('text')
    .fontSize(9)
    .fillColor(MUTED)
    .text(`Émis le ${longDate(data.issuedAt, PARIS)}`, left + width / 2, doc.y + 2, {
      width: width / 2,
      align: 'right',
    });

  // Titre.
  doc.y = Math.max(headerBottom, doc.y) + 40;
  doc.font('title').fontSize(30).fillColor(INK).text(RECEIPT_TITLES[data.kind], left, doc.y);
  const subtitle = [
    payment.period && payment.paymentKind === 'RENT'
      ? capitalize(monthLabel(payment.period))
      : null,
    `Box ${unit.reference}`,
    unit.siteName,
  ]
    .filter(Boolean)
    .join(' · ');
  doc.font('text').fontSize(11).fillColor(ACCENT).text(subtitle);

  // Locataire et box, côte à côte.
  doc.y += 28;
  const blockTop = doc.y;
  const block = (x: number, label: string, lines: (string | null)[]) => {
    doc
      .font('text')
      .fontSize(8)
      .fillColor(MUTED)
      .text(label.toUpperCase(), x, blockTop, {
        width: width / 2 - 16,
        characterSpacing: 0.6,
      });
    doc.moveDown(0.3);
    lines.forEach((line, i) => {
      if (!line) return;
      doc
        .font(i === 0 ? 'strong' : 'text')
        .fontSize(10.5)
        .fillColor(i === 0 ? INK : MUTED)
        .text(line, x, doc.y, { width: width / 2 - 16 });
    });
    return doc.y;
  };
  const leftEnd = block(left, 'Locataire', [
    `${tenant.firstName} ${tenant.lastName}`,
    tenant.address,
  ]);
  const rightEnd = block(left + width / 2, 'Box', [
    `Box ${unit.reference} · ${unit.siteName}`,
    unit.siteAddress,
  ]);

  // Détail du paiement.
  doc.y = Math.max(leftEnd, rightEnd) + 28;
  const rows: [string, string][] = [
    payment.paymentKind === 'RENT'
      ? ['Période', capitalize(periodRange(payment.period!))]
      : ['Objet', 'Dépôt de garantie'],
    [payment.paymentKind === 'RENT' ? 'Loyer' : 'Montant du dépôt', euros(payment.amountDueCents)],
    ['Montant reçu', euros(payment.amountPaidCents)],
    ...(data.kind === 'PARTIAL_RECEIPT'
      ? [['Reste dû', euros(payment.amountDueCents - payment.amountPaidCents)] as [string, string]]
      : []),
    ['Date du paiement', payment.paidAt ? longDate(payment.paidAt) : '—'],
    ['Mode de paiement', payment.method ? capitalize(METHODS[payment.method]) : '—'],
  ];
  doc
    .moveTo(left, doc.y)
    .lineTo(left + width, doc.y)
    .strokeColor(RULE)
    .lineWidth(0.75)
    .stroke();
  for (const [label, value] of rows) {
    const y = doc.y + 9;
    doc
      .font('text')
      .fontSize(10)
      .fillColor(MUTED)
      .text(label, left, y, { width: width / 2 });
    doc
      .font('strong')
      .fontSize(10)
      .fillColor(INK)
      .text(value, left + width / 2, y, { width: width / 2, align: 'right' });
    doc.y += 9;
    doc
      .moveTo(left, doc.y)
      .lineTo(left + width, doc.y)
      .strokeColor(RULE)
      .stroke();
  }

  // Déclaration, mention « pour acquit » pour une quittance, signature de la société.
  doc.y += 24;
  doc.font('text').fontSize(10.5).fillColor(INK).text(statement(data), left, doc.y, {
    width,
    lineGap: 4,
  });
  doc.y += 20;
  if (data.kind !== 'PARTIAL_RECEIPT') {
    doc.font('strong').fontSize(10.5).text('Pour acquit,', left, doc.y);
  }
  doc
    .font('text')
    .fontSize(10.5)
    .fillColor(MUTED)
    .text(`${company.name}, le ${longDate(data.issuedAt, PARIS)}`);

  // Pied de page.
  const footer = `Document émis avec Loumybox pour ${company.name}. Conservez-le : il prouve votre paiement.`;
  doc
    .font('text')
    .fontSize(8)
    .fillColor(MUTED)
    .text(footer, left, doc.page.height - doc.page.margins.bottom - 12, {
      width,
      align: 'center',
      lineBreak: false,
    });

  doc.end();
  return done;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const receiptSelect = {
  id: true,
  kind: true,
  period: true,
  amountDueCents: true,
  amountPaidCents: true,
  paidAt: true,
  method: true,
  receiptNumber: true,
  receiptDocument: { select: { id: true, fileKey: true } },
  lease: {
    select: {
      id: true,
      unitId: true,
      tenantId: true,
      unit: {
        select: {
          reference: true,
          site: {
            select: {
              id: true,
              name: true,
              address: true,
              company: {
                select: { id: true, name: true, legalForm: true, siret: true, address: true },
              },
            },
          },
        },
      },
      tenant: { select: { firstName: true, lastName: true, email: true, address: true } },
    },
  },
} satisfies Prisma.PaymentSelect;

/**
 * Émet le document d'une échéance où un paiement a été saisi : quittance (numérotée) si le loyer
 * est soldé, reçu de dépôt, ou reçu de paiement partiel. Le document précédent de l'échéance
 * (un reçu partiel) est remplacé. Le numéro de quittance est attribué une fois pour toutes.
 * Renvoie null si rien n'a été payé.
 */
export async function issueReceipt(
  prisma: PrismaClient,
  storage: FileStorage,
  paymentId: string,
  now = new Date(),
) {
  const payment = await prisma.payment.findUniqueOrThrow({
    where: { id: paymentId },
    select: receiptSelect,
  });
  if (payment.amountPaidCents === 0) return null;
  const kind = receiptKind(payment);
  const { site } = payment.lease.unit;
  const company = site.company;

  let number = payment.receiptNumber;
  if (kind === 'RENT_RECEIPT' && !number) {
    number = await prisma.$transaction(async (tx) => {
      // Verrou sur l'échéance : deux émissions simultanées n'attribuent qu'un numéro.
      const [locked] = await tx.$queryRaw<{ receiptNumber: string | null }[]>`
        SELECT "receiptNumber" FROM "Payment" WHERE "id" = ${paymentId} FOR UPDATE`;
      if (locked?.receiptNumber) return locked.receiptNumber;
      const next = await nextReceiptNumber(tx, company, parisToday(now).getUTCFullYear());
      await tx.payment.update({ where: { id: paymentId }, data: { receiptNumber: next } });
      return next;
    });
  }

  const data: ReceiptData = {
    kind,
    number: kind === 'RENT_RECEIPT' ? number : null,
    issuedAt: now,
    company,
    tenant: payment.lease.tenant,
    unit: {
      reference: payment.lease.unit.reference,
      siteName: site.name,
      siteAddress: site.address,
    },
    payment: {
      paymentKind: payment.kind,
      period: payment.period,
      amountDueCents: payment.amountDueCents,
      amountPaidCents: payment.amountPaidCents,
      paidAt: payment.paidAt,
      method: payment.method,
    },
  };
  const pdf = await renderReceipt(data);
  const fileKey = newFileKey();
  await storage.put(fileKey, pdf);
  const document = await prisma.$transaction(async (tx) => {
    const created = await tx.document.create({
      data: {
        companyId: company.id,
        siteId: site.id,
        unitId: payment.lease.unitId,
        leaseId: payment.lease.id,
        tenantId: payment.lease.tenantId,
        type: 'RECEIPT',
        fileKey,
        mimeType: 'application/pdf',
        sizeBytes: pdf.length,
      },
      select: { id: true },
    });
    await tx.payment.update({
      where: { id: paymentId },
      data: { receiptDocumentId: created.id },
    });
    return created;
  });
  if (payment.receiptDocument) await deleteDocuments(prisma, storage, [payment.receiptDocument]);
  return {
    documentId: document.id,
    pdf,
    data,
    tenantEmail: payment.lease.tenant.email,
    companyId: company.id,
    leaseId: payment.lease.id,
  };
}
