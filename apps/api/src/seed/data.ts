/**
 * Données de démonstration, reprises des maquettes Figma (page « 04 Web », écrans du
 * 10 décembre 2026) et des documents du projet.
 *
 * Source de chaque valeur :
 *  - [doc]     : citée dans docs/ (charte éditoriale, paiements, modèle de données) ;
 *  - [figma]   : lue dans les maquettes ;
 *  - [complété] : les maquettes montrent le box occupé ou le chiffre, sans le détail (nom du
 *                 locataire, date d'entrée) : valeur fictive cohérente avec l'écran.
 *
 * Les dates sont calculées à partir de « aujourd'hui » : la démo montre toujours un loyer en retard,
 * une demande en attente et une visite à confirmer, quel que soit le jour où l'on lance le seed.
 * Les anciennetés sont comptées en mois avant le mois en cours (décembre 2026 sur les maquettes).
 */

/** Mot de passe de tous les comptes de démo (8 caractères dont un chiffre, règle de V1). */
export const DEMO_PASSWORD = 'demo1234';

export type SeedUnit = { reference: string; monthlyRentCents: number; areaM2: number };

export type SeedPerson = { firstName: string; lastName: string; email: string };

export const owners = {
  // [figma] Propriétaire d'ABCSCI et associée de CFVSCI (exemple du modèle de données [doc]).
  main: { firstName: 'Claire', lastName: 'Martin', email: 'proprietaire@demo.loumybox.fr' },
  // [figma] Propriétaire de CFVSCI.
  cfv: { firstName: 'Paul', lastName: 'Garnier', email: 'cfvsci@demo.loumybox.fr' },
} satisfies Record<string, SeedPerson>;

export const tenants = {
  sophie: { firstName: 'Sophie', lastName: 'Bernard', email: 'sophie.bernard@demo.loumybox.fr' }, // [doc]
  thomas: { firstName: 'Thomas', lastName: 'Leroy', email: 'thomas.leroy@demo.loumybox.fr' }, // [doc]
  lucas: { firstName: 'Lucas', lastName: 'Moreau', email: 'lucas.moreau@demo.loumybox.fr' }, // [doc]
} satisfies Record<string, SeedPerson>;

const euros = (n: number) => n * 100;

/** Loyer selon la surface : grilles des pages publiques et des listes de paiements [figma]. */
const MOULIN_RENTS: Record<number, number> = { 4: 55, 6: 70, 8: 85, 10: 100, 12: 120 };
// 4 et 12 m² [complété] : entre les loyers voisins de la grille « de 45 à 140 € ».
const SAINT_MICHEL_RENTS: Record<number, number> = {
  3: 45,
  4: 55,
  5: 65,
  6: 70,
  7: 80,
  8: 90,
  10: 95,
  12: 115,
  15: 140,
};

/** Box d'un site : surfaces du plan [figma], loyer de la grille du site. */
function units(prefix: string, areas: number[], rents: Record<number, number>): SeedUnit[] {
  return areas.map((areaM2, i) => ({
    reference: `${prefix}${String(i + 1).padStart(2, '0')}`,
    areaM2,
    monthlyRentCents: euros(rents[areaM2]!),
  }));
}

export const companies = [
  {
    key: 'abc',
    name: 'ABCSCI', // [doc]
    inboundEmail: 'abcsci@loumybox.fr', // [doc]
    site: {
      name: 'Les Box du Moulin', // [doc]
      publicSlug: 'les-box-du-moulin',
      address: '12 rue du Moulin', // [figma]
      rentalMode: 'DIRECT', // [figma] « location directe »
      // [figma] « 7j/7 · 6h – 22h » sous le code d'accès (Mobile / C / 09) (W19)
      access: { accessDays: 'EVERY_DAY', accessOpensAt: '06:00', accessClosesAt: '22:00' },
      amenities: ['CODE_GATE', 'VIDEO_SURVEILLANCE', 'LIGHTING'],
      units: units('A', [4, 4, 4, 6, 6, 6, 8, 8, 8, 10, 6, 10, 12], MOULIN_RENTS), // [figma]
    },
  },
  {
    key: 'cfv',
    name: 'CFVSCI', // [doc]
    inboundEmail: 'cfvsci@loumybox.fr', // [figma]
    site: {
      name: 'Box Saint-Michel', // [doc]
      publicSlug: 'box-saint-michel',
      address: '3 avenue Saint-Michel', // [figma]
      rentalMode: 'REQUEST', // [figma] « réservation sur demande »
      // [figma] « Accès 7j/7, de 7h à 21h », « Portail à code individuel » (Web / E / 01) (W19)
      access: { accessDays: 'EVERY_DAY', accessOpensAt: '07:00', accessClosesAt: '21:00' },
      amenities: ['CODE_GATE'],
      // prettier-ignore
      units: units('B', [3, 3, 4, 10, 4, 4, 7, 7, 3, 6, 6, 6, 8, 8, 8, 10, 12, 5, 5, 5, 8, 12, 15, 15], SAINT_MICHEL_RENTS), // [figma]
    },
  },
] as const;

export type PaymentPreference = 'CHECK' | 'CASH' | 'TRANSFER' | 'DIRECT_DEBIT';

/**
 * Bail en cours. `since` : mois d'entrée, en mois avant le mois en cours. `month` : le loyer du
 * mois en cours — payé (par défaut), en retard (relancé) ou attendu (chèque ou virement annoncé,
 * échéance le 15).
 */
export type SeedLease = {
  company: 'abc' | 'cfv';
  unit: string;
  tenant: SeedPerson & { phone?: string; paymentPreference: PaymentPreference };
  since: number;
  month?: 'late' | 'awaiting';
  accessCode?: string;
};

/** Locataire fictif [complété] : adresse de démo, paiement par virement sauf mention. */
const person = (
  firstName: string,
  lastName: string,
  paymentPreference: PaymentPreference = 'TRANSFER',
) => ({
  firstName,
  lastName,
  email: `${firstName}.${lastName}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z.]/g, '')
    .concat('@demo.loumybox.fr'),
  paymentPreference,
});

/**
 * Les 29 baux en cours des maquettes : 10 box occupés sur 13 au Moulin, 19 sur 24 à Saint-Michel
 * (écran « Sociétés »). Locataires nommés, box, paiement et ancienneté : liste « Locataires » et
 * « Suivi des paiements » [figma].
 */
export const leases: SeedLease[] = [
  // ── Les Box du Moulin : libres A05, A11 (6 m²) et A12 (10 m²) [figma] ──
  { company: 'abc', unit: 'A01', since: 34, tenant: person('Nadia', 'Roussel', 'DIRECT_DEBIT') }, // [figma] févr. 2024
  { company: 'abc', unit: 'A02', since: 9, tenant: person('Antoine', 'Girard') },
  // [figma] janv. 2026, virement attendu : loyer de décembre en retard, relancé.
  {
    company: 'abc',
    unit: 'A03',
    since: 11,
    month: 'late',
    tenant: { ...tenants.thomas, paymentPreference: 'TRANSFER' },
  },
  { company: 'abc', unit: 'A04', since: 15, tenant: person('Manon', 'Lefebvre', 'CHECK') },
  { company: 'abc', unit: 'A06', since: 5, tenant: person('Pierre', 'Dubois') },
  // [figma] mars 2025, prélèvement, code 2580 # (fiche box A07).
  {
    company: 'abc',
    unit: 'A07',
    since: 21,
    accessCode: '2580#',
    tenant: { ...tenants.sophie, phone: '06 71 40 28 93', paymentPreference: 'DIRECT_DEBIT' },
  },
  { company: 'abc', unit: 'A08', since: 26, tenant: person('Chloé', 'Mercier') },
  { company: 'abc', unit: 'A09', since: 18, tenant: person('Léa', 'Fontaine', 'CHECK') }, // [figma] juin 2025
  { company: 'abc', unit: 'A10', since: 3, tenant: person('Julien', 'Faure') },
  { company: 'abc', unit: 'A13', since: 12, tenant: person('Élodie', 'Chevalier', 'DIRECT_DEBIT') },

  // ── Box Saint-Michel : libres B09, B21 (visites) et B24 ; B18 et B19 en attente ──
  { company: 'cfv', unit: 'B01', since: 7, tenant: person('Romain', 'Fabre') },
  { company: 'cfv', unit: 'B02', since: 20, tenant: person('Alice', 'Gauthier', 'CHECK') },
  { company: 'cfv', unit: 'B03', since: 4, tenant: person('Vincent', 'Morel') },
  { company: 'cfv', unit: 'B04', since: 43, tenant: person('Emma', 'Petit', 'CASH') }, // [figma] mai 2023
  { company: 'cfv', unit: 'B05', since: 16, tenant: person('Clara', 'Fournier') },
  { company: 'cfv', unit: 'B06', since: 10, tenant: person('Hélène', 'Masson', 'CHECK') },
  // [figma] oct. 2025, virement attendu.
  { company: 'cfv', unit: 'B07', since: 14, month: 'awaiting', tenant: person('Hugo', 'Lambert') },
  { company: 'cfv', unit: 'B08', since: 30, tenant: person('Bastien', 'Roy') },
  { company: 'cfv', unit: 'B10', since: 2, tenant: person('Pauline', 'Leclerc') },
  { company: 'cfv', unit: 'B11', since: 22, tenant: person('Damien', 'Picard', 'CASH') },
  // [figma] sept. 2024, chèque attendu.
  {
    company: 'cfv',
    unit: 'B12',
    since: 27,
    month: 'awaiting',
    tenant: person('Karim', 'Haddad', 'CHECK'),
  },
  { company: 'cfv', unit: 'B13', since: 8, tenant: person('Aurélie', 'Noël') },
  { company: 'cfv', unit: 'B14', since: 13, tenant: person('Florian', 'Brun') },
  { company: 'cfv', unit: 'B15', since: 6, tenant: person('Margaux', 'Henry', 'CHECK') },
  { company: 'cfv', unit: 'B16', since: 24, tenant: person('Sébastien', 'Perrot') },
  { company: 'cfv', unit: 'B17', since: 17, tenant: person('Lucie', 'Colin') },
  { company: 'cfv', unit: 'B20', since: 3, tenant: person('Théo', 'Arnaud') },
  { company: 'cfv', unit: 'B22', since: 19, tenant: person('Mélanie', 'Caron') },
  { company: 'cfv', unit: 'B23', since: 11, tenant: person('Olivier', 'Marchal') },
];

/** Demande acceptée, bail à signer : le 2e box « en attente » de Saint-Michel [complété]. */
export const acceptedApplication = { unit: 'B19', tenant: person('Yanis', 'Benali', 'CHECK') };

/** Associés de CFVSCI, en lecture seule (écran « Sociétés ») [figma]. */
export const cfvPartners: SeedPerson[] = [
  { firstName: 'Anne', lastName: 'Marchand', email: 'anne.marchand@demo.loumybox.fr' },
  { firstName: 'Marc', lastName: 'Lefèvre', email: 'marc.lefevre@demo.loumybox.fr' },
];

/**
 * Visites de Saint-Michel (tableau de bord) [figma] : `inDays` jours après aujourd'hui, heure de
 * Paris.
 */
export const visits = [
  {
    visitor: { firstName: 'Nicolas', lastName: 'Perrin', email: 'nicolas.perrin@demo.loumybox.fr' },
    unit: 'B21',
    inDays: 2,
    time: '10:00',
    status: 'TO_CONFIRM',
  },
  {
    visitor: { firstName: 'Inès', lastName: 'Garnier', email: 'ines.garnier@demo.loumybox.fr' },
    unit: 'B09',
    inDays: 4,
    time: '14:00',
    status: 'CONFIRMED',
  },
  {
    visitor: { firstName: 'Paul', lastName: 'Vidal', email: 'paul.vidal@demo.loumybox.fr' },
    unit: null,
    inDays: 6,
    time: '10:30',
    status: 'CONFIRMED',
  },
] as const;

/** Premier jour du mois, en UTC, décalé de `offset` mois. */
export function monthStart(today: Date, offset = 0): Date {
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 1));
}

/** Jour `day` du mois commençant à `month`. */
export function dayOf(month: Date, day: number): Date {
  return new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), day));
}

const DAY = 24 * 60 * 60 * 1000;

/** Statut d'une échéance non payée : LATE dès le lendemain de la date d'échéance (document Paiements). */
export function unpaidStatus(dueDate: Date, today: Date): 'PENDING' | 'LATE' {
  return today.getTime() >= dueDate.getTime() + DAY ? 'LATE' : 'PENDING';
}

/** Jours de retard déclenchant chaque niveau de relance (document Paiements). */
export const REMINDER_DAYS = { 1: 5, 2: 15, 3: 30 } as const;

/** Relances déjà parties pour une échéance non payée, avec leur date d'envoi. */
export function remindersDue(dueDate: Date, today: Date): { level: number; sentAt: Date }[] {
  return Object.entries(REMINDER_DAYS)
    .map(([level, days]) => ({
      level: Number(level),
      sentAt: new Date(dueDate.getTime() + days * DAY),
    }))
    .filter((r) => r.sentAt.getTime() <= today.getTime());
}

/**
 * Emails rangés de la démo (maquette « Web / Navigation / 02 ») [figma] : reçus sur l'adresse
 * d'ABCSCI, `daysAgo` jours avant aujourd'hui. `from` est un locataire (rangé dans son box) ou
 * une adresse inconnue (à ranger).
 */
export const demoEmails = [
  {
    from: 'thomas' as const,
    daysAgo: 4,
    subject: 'Retard de paiement de décembre',
    text: 'Bonjour,\n\nJe suis en retard pour le loyer de ce mois, je fais le virement vendredi.\n\nDésolé pour le contretemps,\nThomas Leroy',
  },
  {
    from: 'sophie' as const,
    daysAgo: 8,
    subject: 'Attestation d’assurance 2027',
    text: 'Bonjour,\n\nVoici mon attestation d’assurance pour 2027, comme demandé.\n\nBonne journée,\nSophie Bernard',
    attachment: 'attestation-assurance-2027.pdf', // [figma] « 1 pièce jointe » (W18)
  },
  {
    from: 'avis@assurances-exemple.fr',
    daysAgo: 21,
    subject: 'Avis d’échéance 2027',
    text: 'Madame, Monsieur,\n\nVous trouverez ci-dessous l’avis d’échéance 2027 du contrat multirisque du site Les Box du Moulin.\n\nLe service clients',
  },
];
