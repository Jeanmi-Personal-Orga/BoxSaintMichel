import { auth } from '@/lib/auth'
import { apiFetchAuth } from '@/lib/api'
import DashboardCards from './DashboardCards'

export default async function DashboardPage() {
  const session = await auth()
  if (!session) return null

  const [sites, folders, tenants, activeLeases] = await Promise.all([
    apiFetchAuth('/api/sites', session.token),
    apiFetchAuth('/api/folders', session.token),
    apiFetchAuth('/api/tenants', session.token),
    apiFetchAuth('/api/leases/rented', session.token),
  ])

  const stats = {
    totalSites: sites?.length || 0,
    totalFolders: folders?.length || 0,
    totalTenants: tenants?.length || 0,
    activeLeases: activeLeases?.length || 0,
    freeFolders: folders?.filter((f: any) => f.status === 'libre').length || 0,
    occupiedFolders: folders?.filter((f: any) => f.status === 'occupe').length || 0,
  }

  return (
    <div>
      <h1 className="mb-8 text-2xl font-bold">Tableau de bord</h1>
      <DashboardCards stats={stats} />
    </div>
  )
}
