'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { Building2, FolderKanban, Users, FileText, Shield, LogOut } from 'lucide-react'

const links = [
  { href: '/', label: 'Sites', icon: Building2 },
  { href: '/louer', label: 'Locations', icon: FileText },
  { href: '/locataires', label: 'Locataires', icon: Users },
  { href: '/dossiers', label: 'Dossiers', icon: FolderKanban },
]

export default function Sidebar({ user }: { user: any }) {
  const pathname = usePathname()
  const isAdmin = user?.role === 'admin'

  return (
    <aside className="flex w-64 flex-col border-r bg-white">
      <div className="border-b p-4">
        <h2 className="text-lg font-bold">BoxSaintMichel</h2>
        <p className="text-sm text-gray-500">{user?.email}</p>
      </div>
      <nav className="flex-1 p-4">
        {links.map((link) => {
          const Icon = link.icon
          const active = pathname === link.href
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`mb-1 flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                active ? 'bg-blue-50 text-blue-700' : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              <Icon size={18} />
              {link.label}
            </Link>
          )
        })}
        {isAdmin && (
          <Link
            href="/admin/users"
            className={`mt-4 flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
              pathname.startsWith('/admin') ? 'bg-purple-50 text-purple-700' : 'text-gray-700 hover:bg-gray-100'
            }`}
          >
            <Shield size={18} />
            Administration
          </Link>
        )}
      </nav>
      <div className="border-t p-4">
        <button
          onClick={() => signOut({ callbackUrl: '/login' })}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
        >
          <LogOut size={18} />
          Déconnexion
        </button>
      </div>
    </aside>
  )
}
