import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';

/** Préparation des données par l'API, pour que chaque parcours parte d'un état connu. */
export const API_URL = process.env.E2E_API_URL ?? 'http://localhost:4000';
export const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? 'http://localhost:8025';
export const PASSWORD = 'parcours2026';

/** Adresse unique à chaque passage : les parcours ne se gênent pas et peuvent être relancés. */
export const uniqueEmail = (who: string) => `${who}.${randomUUID().slice(0, 8)}@e2e.loumybox.fr`;
export const uniqueName = (prefix: string) => `${prefix} ${randomUUID().slice(0, 6).toUpperCase()}`;

export async function api<T = unknown>(
  method: string,
  path: string,
  token?: string | null,
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} → ${response.status} ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

export async function register(email: string, firstName: string, lastName: string) {
  const { accessToken } = await api<{ accessToken: string }>('POST', '/auth/register', null, {
    email,
    password: PASSWORD,
    firstName,
    lastName,
    acceptTerms: true,
  });
  return accessToken;
}

type Id = { id: string };

/**
 * Un propriétaire prêt à l'emploi : société prise en main, un site public en location
 * sur demande et deux box libres.
 */
export async function ownerWithSite() {
  const email = uniqueEmail('proprietaire');
  const token = await register(email, 'Claire', 'Martin');
  const company = await api<Id & { name: string }>('POST', '/companies', token, {
    name: uniqueName('SCI'),
  });
  const site = await api<Id & { name: string; publicSlug: string }>(
    'POST',
    `/companies/${company.id}/sites`,
    token,
    { name: uniqueName('Les Box'), address: '12 rue du Moulin, 35000 Rennes' },
  );
  await api('PATCH', `/companies/${company.id}/sites/${site.id}`, token, { isPublic: true });
  const units: (Id & { reference: string })[] = [];
  for (const [reference, rent] of [
    ['B01', 6500],
    ['B02', 8000],
  ] as const) {
    units.push(
      await api('POST', `/companies/${company.id}/sites/${site.id}/units`, token, {
        reference,
        areaM2: 9,
        monthlyRentCents: rent,
        depositCents: rent,
      }),
    );
  }
  await api('POST', `/companies/${company.id}/onboarding/complete`, token);
  return { email, token, company, site, units };
}

/** Connexion par la page de connexion, comme un utilisateur. */
export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto('/connexion');
  // Le bouton s'active une fois React chargé : remplir avant risque d'être perdu.
  await expect(page.getByRole('button', { name: 'Se connecter' })).toBeEnabled();
  await page.getByLabel('Adresse email').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).not.toHaveURL(/\/connexion/);
}

/** Dernier email reçu par une adresse dans Mailpit (le serveur de test des emails). */
export async function lastEmail(to: string, subject: RegExp) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const search = (await (
      await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)
    ).json()) as { messages: { ID: string; Subject: string }[] };
    const found = search.messages.find((m) => subject.test(m.Subject));
    if (found) {
      return (await (await fetch(`${MAILPIT_URL}/api/v1/message/${found.ID}`)).json()) as {
        Subject: string;
        Text: string;
      };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Aucun email « ${subject} » pour ${to}`);
}

/** Date du jour à Paris, au format AAAA-MM-JJ. */
export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
