'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Pencil, Plus, Phone, Mail, Trash2 } from 'lucide-react'
import TenantDetailDialog from '@/components/TenantDetailDialog'

export default function TenantList({ tenants, token }: { tenants: any[]; token: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '', email: '' })
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const confirmRef = useRef<() => void>(() => {})
  const [detailId, setDetailId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  function resetForm() {
    setForm({ firstName: '', lastName: '', phone: '', email: '' })
    setEditId(null)
  }

  function openEdit(tenant: any) {
    setForm({ firstName: tenant.firstName, lastName: tenant.lastName, phone: tenant.phone || '', email: tenant.email || '' })
    setEditId(tenant.id)
    setOpen(true)
  }

  async function saveTenant(e: React.FormEvent) {
    e.preventDefault()
    if (editId) {
      await apiFetchAuth(`/api/tenants/${editId}`, token, {
        method: 'PUT',
        body: JSON.stringify(form),
      })
    } else {
      await apiFetchAuth('/api/tenants', token, {
        method: 'POST',
        body: JSON.stringify(form),
      })
    }
    setOpen(false)
    resetForm()
    router.refresh()
  }

  function handleDelete(tenantId: string) {
    confirmRef.current = async () => {
      await apiFetchAuth(`/api/tenants/${tenantId}`, token, { method: 'DELETE' })
      setConfirmDelete(null)
      router.refresh()
    }
    setConfirmDelete(tenantId)
  }

  return (
    <div>
      <div className="mb-6 flex gap-2">
        <Button onClick={() => { resetForm(); setOpen(true) }}><Plus /> Nouveau locataire</Button>
      </div>
      <Dialog open={open} onOpenChange={(v) => { if (!v) resetForm(); setOpen(v) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editId ? 'Modifier le locataire' : 'Nouveau locataire'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveTenant} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Prénom</label>
                <Input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Nom</label>
                <Input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} required />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Téléphone</label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Email</label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <Button type="submit">{editId ? 'Enregistrer' : 'Créer'}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tenants?.map((t: any) => (
          <Card key={t.id} className="cursor-pointer transition-shadow hover:shadow-md" onClick={() => { setDetailId(t.id); setDetailOpen(true) }}>
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <CardTitle className="text-base">{t.firstName} {t.lastName}</CardTitle>
              <div className="flex items-center gap-0.5">
                <button onClick={(e) => { e.stopPropagation(); openEdit(t) }} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <Pencil size={14} />
                </button>
                <button onClick={(e) => { e.stopPropagation(); handleDelete(t.id) }} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 size={14} />
                </button>
              </div>
            </CardHeader>
            <CardContent className="space-y-1 text-sm text-muted-foreground">
              {t.phone && <p className="flex items-center gap-2"><Phone size={14} />{t.phone}</p>}
              {t.email && <p className="flex items-center gap-2"><Mail size={14} />{t.email}</p>}
              <p className="text-xs">{t._count?.leases ?? 0} location(s)</p>
            </CardContent>
          </Card>
        ))}
        {(!tenants || tenants.length === 0) && (
          <p className="col-span-full text-muted-foreground">Aucun locataire.</p>
        )}
      </div>

      <TenantDetailDialog
        tenantId={detailId}
        open={detailOpen}
        onOpenChange={(v) => { setDetailOpen(v); if (!v) router.refresh() }}
        token={token}
      />

      <Dialog open={!!confirmDelete} onOpenChange={(v) => { if (!v) setConfirmDelete(null) }}>
        <DialogContent showCloseButton={false} className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirmation</DialogTitle>
            <DialogDescription>Supprimer ce locataire ?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>Annuler</Button>
            <Button variant="destructive" onClick={() => confirmRef.current()}>Supprimer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
