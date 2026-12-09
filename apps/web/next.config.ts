import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  // Le paquet partagé est en TypeScript, Next le compile avec le reste du site.
  transpilePackages: ['@loumybox/shared'],
};

export default nextConfig;
