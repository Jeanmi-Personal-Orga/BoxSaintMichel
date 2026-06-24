import { auth } from '@/lib/auth'
import { apiFetchAuth } from '@/lib/api'
import RentedList from './RentedList'

export default async function LouerPage() {
  const session = await auth()
  if (!session) return null
  const leases = await apiFetchAuth('/api/leases/rented', session.token)

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Locations en cours</h1>
      <RentedList leases={leases} />
    </div>
  )
}
