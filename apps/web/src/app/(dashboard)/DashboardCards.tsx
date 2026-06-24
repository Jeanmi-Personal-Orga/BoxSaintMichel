'use client'

import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Building2, FolderKanban, Users, FileText, Home, Key } from 'lucide-react'

const cards = [
  { label: 'Sites', key: 'totalSites', icon: Building2, href: '/sites', color: 'text-blue-600' },
  { label: 'Dossiers', key: 'totalFolders', icon: FolderKanban, href: '/dossiers', color: 'text-amber-600' },
  { label: 'Dossiers occupés', key: 'occupiedFolders', icon: Key, href: '/louer', color: 'text-green-600' },
  { label: 'Dossiers libres', key: 'freeFolders', icon: Home, href: '/dossiers', color: 'text-gray-600' },
  { label: 'Locations en cours', key: 'activeLeases', icon: FileText, href: '/louer', color: 'text-purple-600' },
  { label: 'Locataires', key: 'totalTenants', icon: Users, href: '/locataires', color: 'text-cyan-600' },
]

export default function DashboardCards({ stats }: { stats: Record<string, number> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => {
        const Icon = card.icon
        return (
          <Link key={card.key} href={card.href}>
            <Card className="transition-shadow hover:shadow-md">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{card.label}</CardTitle>
                <Icon className={`h-5 w-5 ${card.color}`} />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">{stats[card.key]}</p>
              </CardContent>
            </Card>
          </Link>
        )
      })}
    </div>
  )
}
