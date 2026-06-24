'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { FolderKanban, Plus, Home } from 'lucide-react'

export default function FolderList({ folders, sites, token }: { folders: any[]; sites: any[]; token: string }) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [siteId, setSiteId] = useState('')

  async function createFolder(e: React.FormEvent) {
    e.preventDefault()
    await apiFetchAuth('/api/folders', token, {
      method: 'POST',
      body: JSON.stringify({ name, siteId }),
    })
    setShowForm(false)
    setName('')
    setSiteId('')
    router.refresh()
  }

  return (
    <div>
      <button
        onClick={() => setShowForm(true)}
        className="mb-4 flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
      >
        <Plus size={16} /> Nouveau dossier
      </button>

      {showForm && (
        <form onSubmit={createFolder} className="mb-6 rounded-lg border bg-white p-4">
          <div className="mb-3">
            <label className="mb-1 block text-sm font-medium">Nom</label>
            <input value={name} onChange={(e) => setName(e.target.value)}
              className="w-full rounded border px-3 py-2 text-sm" required />
          </div>
          <div className="mb-3">
            <label className="mb-1 block text-sm font-medium">Site</label>
            <select value={siteId} onChange={(e) => setSiteId(e.target.value)}
              className="w-full rounded border px-3 py-2 text-sm" required>
              <option value="">Sélectionner un site</option>
              {sites?.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-sm text-white">Créer</button>
            <button type="button" onClick={() => setShowForm(false)}
              className="rounded bg-gray-200 px-4 py-2 text-sm">Annuler</button>
          </div>
        </form>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {folders?.map((f: any) => (
          <div key={f.id} className="rounded-lg border bg-white p-4">
            <div className="flex items-center gap-3">
              <FolderKanban size={24} className="text-amber-600" />
              <div>
                <h3 className="font-semibold">{f.name}</h3>
                <p className="flex items-center gap-1 text-xs text-gray-500">
                  <Home size={12} /> {f.site?.name}
                </p>
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs ${
                  f.status === 'occupe' ? 'bg-green-100 text-green-700' :
                  f.status === 'en_attente' ? 'bg-yellow-100 text-yellow-700' :
                  'bg-gray-100 text-gray-700'
                }`}>
                  {f.status === 'occupe' ? 'Occupé' : f.status === 'en_attente' ? 'En attente' : 'Libre'}
                </span>
              </div>
            </div>
          </div>
        ))}
        {(!folders || folders.length === 0) && (
          <p className="col-span-full text-gray-500">Aucun dossier.</p>
        )}
      </div>
    </div>
  )
}
