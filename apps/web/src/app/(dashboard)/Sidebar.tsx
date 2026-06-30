'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { LayoutDashboard, Building2, FolderKanban, Users, FileText, Shield, LogOut, Mail } from 'lucide-react'

const links = [
  { href: '/', label: 'Tableau de bord', icon: LayoutDashboard },
  { href: '/sites', label: 'Sites', icon: Building2 },
  { href: '/louer', label: 'Locations', icon: FileText },
  { href: '/locataires', label: 'Locataires', icon: Users },
  { href: '/dossiers', label: 'Dossiers', icon: FolderKanban },
]

export default function Sidebar({ user }: { user: any }) {
  const pathname = usePathname()
  const isAdmin = user?.role === 'admin'

  return (
    <aside className="flex w-64 flex-col bg-[#0F1B2D] text-[#E8DCCB]">
      <div className="flex items-center gap-3 border-b border-[#1F5F6B] p-4">
        <img src="/assets/LogoMyLocation-icon.svg" alt="MyLocation" className="h-9 w-9" />
        <div>
          <h2 className="text-lg font-bold">MyLocation</h2>
          {user?.name && <p className="text-sm font-medium text-[#E8DCCB]">{user.name}</p>}
          <p className="text-xs text-[#E8DCCB]/60">{user?.email}</p>
        </div>
      </div>
      <nav className="flex-1 p-3">
        {links.map((link) => {
          const Icon = link.icon
          const active = pathname === link.href
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`mb-1 flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                active ? 'bg-[#1F5F6B] text-[#E8DCCB]' : 'text-[#E8DCCB]/70 hover:bg-[#1F5F6B]/50 hover:text-[#E8DCCB]'
              }`}
            >
              <Icon size={18} />
              {link.label}
            </Link>
          )
        })}
        <Link
          href="/invitations"
          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
            pathname === '/invitations' ? 'bg-[#1F5F6B] text-[#E8DCCB]' : 'text-[#E8DCCB]/70 hover:bg-[#1F5F6B]/50 hover:text-[#E8DCCB]'
          }`}
        >
          <Mail size={18} />
          Invitations
        </Link>
        {isAdmin && (
          <Link
            href="/admin/users"
            className={`mt-4 flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
              pathname.startsWith('/admin') ? 'bg-[#1F5F6B] text-[#E8DCCB]' : 'text-[#E8DCCB]/70 hover:bg-[#1F5F6B]/50 hover:text-[#E8DCCB]'
            }`}
          >
            <Shield size={18} />
            Administration
          </Link>
        )}
      </nav>
      <div className="border-t border-[#1F5F6B] p-3">
        <button
          onClick={() => signOut({ callbackUrl: '/login' })}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#E8DCCB]/70 transition-colors hover:bg-[#1F5F6B]/50 hover:text-[#E8DCCB]"
        >
          <LogOut size={18} />
          Déconnexion
        </button>
      </div>
    </aside>
  )
}
