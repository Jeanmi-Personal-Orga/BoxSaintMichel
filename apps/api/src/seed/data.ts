/**
 * Données de démonstration, reprises des maquettes et des documents du projet.
 *
 * Source de chaque valeur :
 *  - [doc]   : citée dans docs/ (charte éditoriale, paiements, modèle de données) ;
 *  - [figma] : À ALIGNER SUR LES MAQUETTES FIGMA — valeur provisoire, choisie pour que tous les
 *              statuts apparaissent à l'écran, en attendant la lecture du fichier Figma.
 *
 * Les dates sont calculées à partir de « aujourd'hui » : la démo montre toujours un loyer en retard,
 * une demande en attente et une visite à confirmer, quel que soit le jour où l'on lance le seed.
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

/** Box d'un site : références `prefix01` à `prefixNN`, loyer et surface par défaut, exceptions. */
function units(
  prefix: string,
  count: number,
  defaults: { rent: number; area: number },
  overrides: Record<string, Partial<{ rent: number; area: number }>> = {},
): SeedUnit[] {
  return Array.from({ length: count }, (_, i) => {
    const reference = `${prefix}${String(i + 1).padStart(2, '0')}`;
    const o = overrides[reference] ?? {};
    return {
      reference,
      monthlyRentCents: euros(o.rent ?? defaults.rent),
      areaM2: o.area ?? defaults.area,
    };
  });
}

export const companies = [
  {
    key: 'abc',
    name: 'ABCSCI', // [doc]
    inboundEmail: 'abcsci@loumybox.fr', // [doc]
    site: {
      name: 'Les Box du Moulin', // [doc]
      publicSlug: 'les-box-du-moulin',
      address: '[figma] Adresse du site', // [figma]
      // 13 box [doc] ; A07 à 85 € [doc] ; autres loyers et surfaces [figma].
      units: units('A', 13, { rent: 85, area: 6 }),
    },
  },
  {
    key: 'cfv',
    name: 'CFVSCI', // [doc]
    inboundEmail: 'cfvsci@loumybox.fr',
    site: {
      name: 'Box Saint-Michel', // [doc]
      publicSlug: 'box-saint-michel',
      address: '[figma] Adresse du site', // [figma]
      // B18 à 65 € [doc] ; nombre de box, autres loyers et surfaces [figma].
      units: units('B', 18, { rent: 65, area: 4 }),
    },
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
  },
  {
    from: 'avis@assurances-exemple.fr',
    daysAgo: 21,
    subject: 'Avis d’échéance 2027',
    text: 'Madame, Monsieur,\n\nVous trouverez ci-dessous l’avis d’échéance 2027 du contrat multirisque du site Les Box du Moulin.\n\nLe service clients',
  },
];
