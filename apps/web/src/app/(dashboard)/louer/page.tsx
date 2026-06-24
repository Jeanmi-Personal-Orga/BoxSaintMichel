import { auth } from '@/lib/auth'
import { apiFetchAuth } from '@/lib/api'
import RentedList from './RentedList'

export default async function LouerPage() {
  const session = await auth()
  if (!session) return null
  const [activeLeases, historyLeases, folders, tenants] = await Promise.all([
    apiFetchAuth('/api/leases/rented', session.token),
    apiFetchAuth('/api/leases', session.token).then((l: any[]) => l.filter((l: any) => l.endDate)),
    apiFetchAuth('/api/folders', session.token),
    apiFetchAuth('/api/tenants', session.token),
  ])

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Locations</h1>
      <RentedList
        activeLeases={activeLeases}
        historyLeases={historyLeases}
        folders={folders}
        tenants={tenants}
        token={session.token}
      />
    </div>
  )
}
