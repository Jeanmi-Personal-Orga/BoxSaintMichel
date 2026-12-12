import type { Prisma } from '@prisma/client';
import type { FastifyReply } from 'fastify';
import { LEASE_CLAUSES, LEASE_NOTICE, LEASE_OPEN_DURATION } from '@loumybox/shared';
import { ACCENT, drawFooter, drawRows, INK, longDate, MUTED, newPdf, PARIS } from '../files/pdf.ts';
import { euros } from '../payments/receipt.ts';

// Bail en PDF : les conditions de la page « Votre bail » (maquette « Web / E / 09 »), avec
// l'état de la signature. Produit à la demande, toujours d'après le bail tel qu'il est en base.

const PREFERENCES = {
  CHECK: 'Chèque',
  TRANSFER: 'Virement',
  CASH: 'Espèces',
  DIRECT_DEBIT: 'Prélèvement',
} as const;

export type LeaseDocData = {
  status: 'DRAFT' | 'ACTIVE' | 'ENDED';
  startDate: Date;
  endDate: Date | null;
  monthlyRentCents: number;
  depositCents: number;
  paymentDay: number;
  paymentReference: string;
  signatureMode: 'PAPER' | 'SIMULATED' | 'ELECTRONIC';
  signedAt: Date | null;
  company: { name: string; legalForm: string; siret: string | null; address: string | null };
  tenant: {
    firstName: string;
    lastName: string;
    email: string;
    address: string | null;
    paymentPreference: keyof typeof PREFERENCES;
  };
  unit: { reference: string; areaM2: number | null; siteName: string; siteAddress: string };
};

/** Champs à lire pour le document. */
export const leaseDocSelect = {
  status: true,
  startDate: true,
  endDate: true,
  monthlyRentCents: true,
  depositCents: true,
  paymentDay: true,
  paymentReference: true,
  signatureMode: true,
  signedAt: true,
  tenant: {
    select: {
      firstName: true,
      lastName: true,
      email: true,
      address: true,
      paymentPreference: true,
    },
  },
  unit: {
    select: {
      reference: true,
      areaM2: true,
      site: {
        select: {
          name: true,
          address: true,
          company: { select: { name: true, legalForm: true, siret: true, address: true } },
        },
      },
    },
  },
} satisfies Prisma.LeaseSelect;

export function leaseDocData(
  lease: Prisma.LeaseGetPayload<{ select: typeof leaseDocSelect }>,
): LeaseDocData {
  const { company, name, address } = lease.unit.site;
  return {
    ...lease,
    company,
    unit: {
      reference: lease.unit.reference,
      areaM2: lease.unit.areaM2 === null ? null : Number(lease.unit.areaM2),
      siteName: name,
      siteAddress: address,
    },
  };
}

/** « bail-B18-box-saint-michel.pdf », sans accents. */
export function leaseFilename(data: Pick<LeaseDocData, 'unit'>) {
  const slug = `${data.unit.reference}-${data.unit.siteName}`
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `bail-${slug}.pdf`;
}

const area = (m2: number | null) =>
  m2 === null ? null : `${new Intl.NumberFormat('fr-FR').format(m2)} m²`;

/** Phrase de signature, selon l'état du bail. */
function signatureLine(data: LeaseDocData) {
  const tenant = `${data.tenant.firstName} ${data.tenant.lastName}`;
  if (!data.signedAt) return `Bail à signer par ${tenant}.`;
  const on = longDate(data.signedAt, PARIS);
  switch (data.signatureMode) {
    case 'SIMULATED':
      return `Signé en ligne par ${tenant} le ${on}. Signature simulée pendant la bêta : le nom et la date sont enregistrés avec le bail, sans valeur de signature électronique certifiée.`;
    case 'ELECTRONIC':
      return `Signé électroniquement par ${tenant} le ${on}.`;
    case 'PAPER':
      return `Bail signé sur papier, enregistré le ${on}.`;
  }
}

export function renderLease(data: LeaseDocData, now = new Date()): Promise<Buffer> {
  const title = `Bail de location · Box ${data.unit.reference}`;
  const { doc, done } = newPdf({ Title: title, Author: data.company.name });
  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const { company, tenant, unit } = data;
  const tenantName = `${tenant.firstName} ${tenant.lastName}`;

  // En-tête : la société à gauche, l'état et la date d'édition à droite.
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
  const state = {
    DRAFT: data.signedAt ? 'Signé' : 'À signer',
    ACTIVE: 'En cours',
    ENDED: 'Terminé',
  }[data.status];
  doc
    .font('strong')
    .fontSize(11)
    .fillColor(INK)
    .text(state, left + width / 2, top + 4, { width: width / 2, align: 'right' });
  doc
    .font('text')
    .fontSize(9)
    .fillColor(MUTED)
    .text(`Édité le ${longDate(now, PARIS)}`, { width: width / 2, align: 'right' });

  // Titre.
  doc.y = Math.max(headerBottom, doc.y) + 40;
  doc.font('title').fontSize(30).fillColor(INK).text(title, left, doc.y, { width });
  doc
    .font('text')
    .fontSize(11)
    .fillColor(ACCENT)
    .text(`${company.name}, bailleur · ${tenantName}, locataire`);

  // Les deux parties, côte à côte.
  doc.y += 28;
  const blockTop = doc.y;
  const block = (x: number, label: string, lines: (string | null)[]) => {
    doc
      .font('text')
      .fontSize(8)
      .fillColor(MUTED)
      .text(label.toUpperCase(), x, blockTop, { width: width / 2 - 16, characterSpacing: 0.6 });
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
  const leftEnd = block(left, 'Bailleur', [
    company.name,
    company.legalForm,
    company.address,
    company.siret && `SIRET ${company.siret}`,
  ]);
  const rightEnd = block(left + width / 2, 'Locataire', [tenantName, tenant.address, tenant.email]);

  // Conditions principales : les lignes de la page « Votre bail ».
  doc.y = Math.max(leftEnd, rightEnd) + 28;
  const rows: [string, string][] = [
    ['Box', [unit.reference, area(unit.areaM2), unit.siteName].filter(Boolean).join(' · ')],
    ['Adresse', unit.siteAddress],
    ['Durée', data.endDate ? `Jusqu’au ${longDate(data.endDate)}` : LEASE_OPEN_DURATION],
    ['Entrée', longDate(data.startDate)],
    [
      'Loyer',
      `${euros(data.monthlyRentCents)} par mois, payable le ${data.paymentDay === 1 ? '1er' : data.paymentDay}`,
    ],
    ['Dépôt de garantie', euros(data.depositCents)],
    ['Préavis', LEASE_NOTICE],
    ['Paiement', PREFERENCES[tenant.paymentPreference]],
    ['Référence', data.paymentReference],
  ];
  drawRows(doc, rows);

  // Conditions, puis signature.
  doc.y += 20;
  for (const clause of LEASE_CLAUSES) {
    doc.font('text').fontSize(10.5).fillColor(INK).text(clause, left, doc.y, {
      width,
      lineGap: 4,
    });
    doc.y += 10;
  }
  doc.y += 10;
  doc.font('strong').fontSize(10.5).fillColor(INK).text('Signature', left, doc.y);
  doc.moveDown(0.3);
  doc.font('text').fontSize(10.5).fillColor(MUTED).text(signatureLine(data), { width, lineGap: 4 });

  drawFooter(
    doc,
    `Bail édité avec Loumybox pour ${company.name}. Conservez-le avec vos documents.`,
  );
  doc.end();
  return done;
}

/** Envoie le bail en PDF, en téléchargement, avec les en-têtes des autres documents. */
export async function sendLeasePdf(
  reply: FastifyReply,
  lease: Prisma.LeaseGetPayload<{ select: typeof leaseDocSelect }>,
) {
  const data = leaseDocData(lease);
  const pdf = await renderLease(data);
  return reply
    .header('content-type', 'application/pdf')
    .header('content-disposition', `attachment; filename="${leaseFilename(data)}"`)
    .header('cache-control', 'private, no-store')
    .header('x-content-type-options', 'nosniff')
    .header('content-security-policy', "default-src 'none'; sandbox")
    .send(pdf);
}
