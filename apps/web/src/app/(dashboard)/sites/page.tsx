import { auth } from '@/lib/auth'
import { apiFetchAuth } from '@/lib/api'
import SiteList from '../SiteList'

export default async function SitesPage() {
  const session = await auth()
  if (!session) return null
  const sites = await apiFetchAuth('/api/sites', session.token)

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Sites</h1>
      <SiteList sites={sites} token={session.token} />
    </div>
  )
}
