import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'MyLocation',
  description: 'Gestion locative',
  icons: {
    icon: '/assets/LogoMyLocation-icon.svg',
    shortcut: '/assets/LogoMyLocation-icon.svg',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  )
}
