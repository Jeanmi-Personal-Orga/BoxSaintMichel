import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  // Un second serveur de développement à côté du premier (essai des deux domaines, W22).
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  // Le paquet partagé est en TypeScript, Next le compile avec le reste du site.
  transpilePackages: ['@loumybox/shared'],
  // Développement : garder en mémoire les pages compilées (par défaut 5 pages, une minute). Sinon
  // les parcours de bout en bout, lancés en parallèle, attendent des recompilations de 10 s.
  onDemandEntries: { maxInactiveAge: 60 * 60 * 1000, pagesBufferLength: 100 },
};

export default nextConfig;
