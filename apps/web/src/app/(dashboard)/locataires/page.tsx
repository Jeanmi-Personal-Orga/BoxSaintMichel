import { auth } from '@/lib/auth'
import { apiFetchAuth } from '@/lib/api'
import TenantList from './TenantList'

export default async function LocatairesPage() {
  const session = await auth()
  if (!session) return null
  const tenants = await apiFetchAuth('/api/tenants', session.token)

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Locataires</h1>
      <TenantList tenants={tenants} token={session.token} />
    </div>
  )
}
