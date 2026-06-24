import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import UserList from './UserList'

export default async function AdminUsersPage() {
  const session = await auth()
  if (!session) redirect('/login')

  const res = await fetch('http://app:4000/api/auth/me', {
    headers: { Authorization: `Bearer ${session.token}` },
  })
  const user = await res.json()
  if (user.role !== 'admin') redirect('/')

  const users = await apiFetchAuth('/api/users', session.token)

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Gestion des utilisateurs</h1>
      <UserList users={users} token={session.token} />
    </div>
  )
}
