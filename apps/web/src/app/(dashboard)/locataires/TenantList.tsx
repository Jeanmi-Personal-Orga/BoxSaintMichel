'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Plus, Phone, Mail } from 'lucide-react'

export default function TenantList({ tenants, token }: { tenants: any[]; token: string }) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '', email: '' })

  async function createTenant(e: React.FormEvent) {
    e.preventDefault()
    await apiFetchAuth('/api/tenants', token, {
      method: 'POST',
      body: JSON.stringify(form),
    })
    setShowForm(false)
    setForm({ firstName: '', lastName: '', phone: '', email: '' })
    router.refresh()
  }

  return (
    <div>
      <button
        onClick={() => setShowForm(true)}
        className="mb-4 flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
      >
        <Plus size={16} /> Nouveau locataire
      </button>

      {showForm && (
        <form onSubmit={createTenant} className="mb-6 rounded-lg border bg-white p-4">
          <div className="mb-3 grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium">Prénom</label>
              <input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                className="w-full rounded border px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Nom</label>
              <input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className="w-full rounded border px-3 py-2 text-sm" required />
            </div>
          </div>
          <div className="mb-3 grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium">Téléphone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded border px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded border px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-sm text-white">Créer</button>
            <button type="button" onClick={() => setShowForm(false)}
              className="rounded bg-gray-200 px-4 py-2 text-sm">Annuler</button>
          </div>
        </form>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tenants?.map((t: any) => (
          <div key={t.id} className="rounded-lg border bg-white p-4">
            <h3 className="font-semibold">{t.firstName} {t.lastName}</h3>
            <div className="mt-2 space-y-1 text-sm text-gray-500">
              {t.phone && <p className="flex items-center gap-2"><Phone size={14} />{t.phone}</p>}
              {t.email && <p className="flex items-center gap-2"><Mail size={14} />{t.email}</p>}
            </div>
            <p className="mt-2 text-xs text-gray-400">{t._count?.leases ?? 0} location(s)</p>
          </div>
        ))}
        {(!tenants || tenants.length === 0) && (
          <p className="col-span-full text-gray-500">Aucun locataire.</p>
        )}
      </div>
    </div>
  )
}
