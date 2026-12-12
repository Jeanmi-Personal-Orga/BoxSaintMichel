import type { Metadata } from 'next';
import { Cormorant_Garamond, Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { themeScript } from '@/lib/theme';
import './globals.css';

// Polices de la charte : Inter pour le texte, Cormorant Garamond pour les titres.
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-cormorant',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'Loumybox', template: '%s · Loumybox' },
  description: 'Gestion de box de stockage',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Le script du thème pose la classe `dark` avant React : l'écart est voulu.
    <html lang="fr" className={`${inter.variable} ${cormorant.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
