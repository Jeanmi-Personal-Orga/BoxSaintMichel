'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Building2, Plus } from 'lucide-react'

export default function SiteList({ sites, token }: { sites: any[]; token: string }) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')

  async function createSite(e: React.FormEvent) {
    e.preventDefault()
    await apiFetchAuth('/api/sites', token, {
      method: 'POST',
      body: JSON.stringify({ name, address }),
    })
    setShowForm(false)
    setName('')
    setAddress('')
    router.refresh()
  }

  return (
    <div>
      <button
        onClick={() => setShowForm(true)}
        className="mb-4 flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
      >
        <Plus size={16} /> Nouveau site
      </button>

      {showForm && (
        <form onSubmit={createSite} className="mb-6 rounded-lg border bg-white p-4">
          <div className="mb-3">
            <label className="mb-1 block text-sm font-medium">Nom</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded border px-3 py-2 text-sm"
              required
            />
          </div>
          <div className="mb-3">
            <label className="mb-1 block text-sm font-medium">Adresse</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded border px-3 py-2 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-sm text-white">Créer</button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded bg-gray-200 px-4 py-2 text-sm">Annuler</button>
          </div>
        </form>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sites?.map((site: any) => (
          <div key={site.id} className="rounded-lg border bg-white p-4">
            <div className="flex items-center gap-3">
              <Building2 size={24} className="text-blue-600" />
              <div>
                <h3 className="font-semibold">{site.name}</h3>
                {site.address && <p className="text-sm text-gray-500">{site.address}</p>}
                <p className="text-xs text-gray-400">{site._count?.folders ?? 0} dossier(s)</p>
              </div>
            </div>
          </div>
        ))}
        {(!sites || sites.length === 0) && (
          <p className="col-span-full text-gray-500">Aucun site pour le moment.</p>
        )}
      </div>
    </div>
  )
}
