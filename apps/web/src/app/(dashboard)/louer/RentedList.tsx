'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Pencil, Plus, Clock, History, Trash2 } from 'lucide-react'
import LeaseDetailDialog from '@/components/LeaseDetailDialog'

export default function RentedList({ activeLeases, historyLeases, folders, tenants, token }: {
  activeLeases: any[]; historyLeases: any[]; folders: any[]; tenants: any[]; token: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [editLeaseId, setEditLeaseId] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [form, setForm] = useState({
    folderId: '', tenantId: '', startDate: '', endDate: '',
    rentAmount: '', depositAmount: '',
  })
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const confirmRef = useRef<() => void>(() => {})
  const [detailLeaseId, setDetailLeaseId] = useState<string | null>(null)
  const [detailLeaseOpen, setDetailLeaseOpen] = useState(false)

  function resetForm() {
    setForm({ folderId: '', tenantId: '', startDate: '', endDate: '', rentAmount: '', depositAmount: '' })
    setEditLeaseId(null)
  }

  function openEdit(lease: any) {
    setForm({
      folderId: lease.folderId,
      tenantId: lease.tenantId,
      startDate: lease.startDate ? new Date(lease.startDate).toISOString().split('T')[0] : '',
      endDate: lease.endDate ? new Date(lease.endDate).toISOString().split('T')[0] : '',
      rentAmount: String(lease.rentAmount),
      depositAmount: String(lease.depositAmount),
    })
    setEditLeaseId(lease.id)
    setOpen(true)
  }

  async function saveLease(e: React.FormEvent) {
    e.preventDefault()
    if (editLeaseId) {
      await apiFetchAuth(`/api/leases/${editLeaseId}`, token, {
        method: 'PUT',
        body: JSON.stringify({
          startDate: form.startDate,
          endDate: form.endDate || null,
          rentAmount: parseFloat(form.rentAmount),
          depositAmount: parseFloat(form.depositAmount),
        }),
      })
    } else {
      await apiFetchAuth('/api/leases', token, {
        method: 'POST',
        body: JSON.stringify({
          folderId: form.folderId, tenantId: form.tenantId,
          startDate: form.startDate, endDate: form.endDate || undefined,
          rentAmount: parseFloat(form.rentAmount), depositAmount: parseFloat(form.depositAmount),
        }),
      })
    }
    setOpen(false)
    resetForm()
    router.refresh()
  }

  function handleDeleteLease(leaseId: string) {
    confirmRef.current = async () => {
      await apiFetchAuth(`/api/leases/${leaseId}`, token, { method: 'DELETE' })
      setConfirmDelete(null)
      router.refresh()
    }
    setConfirmDelete(leaseId)
  }

  const LeaseTable = ({ data, emptyText }: { data: any[]; emptyText: string }) => (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Location</TableHead>
            <TableHead>Site</TableHead>
            <TableHead>Locataire</TableHead>
            <TableHead>Date d'entrée</TableHead>
            <TableHead>Date de fin</TableHead>
            <TableHead>Loyer</TableHead>
            <TableHead>Dépôt</TableHead>
            <TableHead className="w-10"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data?.map((lease: any) => (
            <TableRow key={lease.id} className="cursor-pointer" onClick={() => { setDetailLeaseId(lease.id); setDetailLeaseOpen(true) }}>
              <TableCell className="font-medium">{lease.folder?.name}</TableCell>
              <TableCell className="text-muted-foreground">{lease.folder?.site?.name}</TableCell>
              <TableCell>{lease.tenant?.firstName} {lease.tenant?.lastName}</TableCell>
              <TableCell>{new Date(lease.startDate).toLocaleDateString('fr-FR')}</TableCell>
              <TableCell>{lease.endDate ? new Date(lease.endDate).toLocaleDateString('fr-FR') : '-'}</TableCell>
              <TableCell>{Number(lease.rentAmount).toLocaleString('fr-FR')} €</TableCell>
              <TableCell>{Number(lease.depositAmount).toLocaleString('fr-FR')} €</TableCell>
              <TableCell>
                <div className="flex items-center gap-0.5">
                  <button onClick={(e) => { e.stopPropagation(); openEdit(lease) }} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <Pencil size={14} />
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); handleDeleteLease(lease.id) }} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                    <Trash2 size={14} />
                  </button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {(!data || data.length === 0) && (
        <p className="p-4 text-center text-muted-foreground">{emptyText}</p>
      )}
    </div>
  )

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Clock className="text-primary" size={22} />
          <h2 className="text-xl font-semibold">En cours</h2>
          <Badge variant="default">{activeLeases?.length || 0}</Badge>
        </div>
        <Button onClick={() => { resetForm(); setOpen(true) }}><Plus /> Nouvelle location</Button>
      </div>
      <LeaseTable data={activeLeases} emptyText="Aucune location en cours." />

      <Dialog open={open} onOpenChange={(v) => { if (!v) resetForm(); setOpen(v) }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editLeaseId ? 'Modifier la location' : 'Nouvelle location'}</DialogTitle></DialogHeader>
          <form onSubmit={saveLease} className="space-y-4">
            {!editLeaseId && (<>
            <div className="space-y-2">
              <label className="text-sm font-medium">Location</label>
              <Select value={form.folderId} onValueChange={(v) => v && setForm({ ...form, folderId: v })}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                <SelectContent className="min-w-[300px]">
                  {folders?.map((f: any) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name} — {f.site?.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Locataire</label>
              <Select value={form.tenantId} onValueChange={(v) => v && setForm({ ...form, tenantId: v })}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                <SelectContent className="min-w-[300px]">
                  {tenants?.map((t: any) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.firstName} {t.lastName}{t.phone ? ` — ${t.phone}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            </>)}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Date d'entrée</label>
                <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Date de fin</label>
                <Input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Loyer mensuel (€)</label>
                <Input type="number" step="0.01" value={form.rentAmount} onChange={(e) => setForm({ ...form, rentAmount: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Dépôt de garantie (€)</label>
                <Input type="number" step="0.01" value={form.depositAmount} onChange={(e) => setForm({ ...form, depositAmount: e.target.value })} required />
              </div>
            </div>
            <Button type="submit">{editLeaseId ? 'Enregistrer' : 'Créer la location'}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <LeaseDetailDialog
        leaseId={detailLeaseId}
        open={detailLeaseOpen}
        onOpenChange={(v) => { setDetailLeaseOpen(v); if (!v) { setDetailLeaseId(null); router.refresh() } }}
        token={token}
      />

      <Dialog open={!!confirmDelete} onOpenChange={(v) => { if (!v) setConfirmDelete(null) }}>
        <DialogContent showCloseButton={false} className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirmation</DialogTitle>
            <DialogDescription>Supprimer cette location ?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>Annuler</Button>
            <Button variant="destructive" onClick={() => confirmRef.current()}>Supprimer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div>
        <button onClick={() => setShowHistory(!showHistory)} className="flex items-center gap-3 text-left">
          <History className="text-muted-foreground" size={22} />
          <h2 className="text-xl font-semibold">Historique</h2>
          <Badge variant="secondary">{historyLeases?.length || 0}</Badge>
          <span className="text-sm text-muted-foreground">{showHistory ? '▲' : '▼'}</span>
        </button>
        {showHistory && (
          <div className="mt-4">
            <LeaseTable data={historyLeases} emptyText="Aucun historique." />
          </div>
        )}
      </div>
    </div>
  )
}
