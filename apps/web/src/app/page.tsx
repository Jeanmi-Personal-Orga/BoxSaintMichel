import { type HealthResponse, healthResponseSchema } from '@loumybox/shared';

export const dynamic = 'force-dynamic';

async function getHealth(): Promise<HealthResponse | null> {
  // Côté serveur, dans Docker, l'API se joint par son nom de service.
  const apiUrl = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) return null;
  try {
    const res = await fetch(`${apiUrl}/health`, { cache: 'no-store' });
    return healthResponseSchema.parse(await res.json());
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const health = await getHealth();
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-8">
      <h1 className="text-3xl font-semibold">Loumybox</h1>
      <p className="text-slate-600">Environnement de développement.</p>
      <p>
        API :{' '}
        {health
          ? `${health.status} (base ${health.database === 'up' ? 'joignable' : 'injoignable'})`
          : 'injoignable'}
      </p>
    </main>
  );
}
