import { auth } from '@/lib/auth'
import { apiFetchAuth } from '@/lib/api'
import FolderList from './FolderList'

export default async function DossiersPage() {
  const session = await auth()
  if (!session) return null
  const [folders, sites] = await Promise.all([
    apiFetchAuth('/api/folders', session.token),
    apiFetchAuth('/api/sites', session.token),
  ])

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Dossiers</h1>
      <FolderList folders={folders} sites={sites} token={session.token} />
    </div>
  )
}
