import { auth } from '@/lib/auth'
import { apiFetchAuth } from '@/lib/api'
import PendingInvitations from './PendingInvitations'

export default async function InvitationsPage() {
  const session = await auth()
  if (!session) return null

  let invitations: any[] = []
  try {
    invitations = await apiFetchAuth('/api/invitations/pending', session.token)
  } catch {}

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Mes invitations</h1>
      <PendingInvitations invitations={invitations} token={session.token} />
    </div>
  )
}
