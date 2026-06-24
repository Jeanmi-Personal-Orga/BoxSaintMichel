'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Plus, Clock, History } from 'lucide-react'

export default function RentedList({ activeLeases, historyLeases, folders, tenants, token }: {
  activeLeases: any[]; historyLeases: any[]; folders: any[]; tenants: any[]; token: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [form, setForm] = useState({
    folderId: '', tenantId: '', startDate: '', endDate: '',
    rentAmount: '', depositAmount: '',
  })

  async function createLease(e: React.FormEvent) {
    e.preventDefault()
    await apiFetchAuth('/api/leases', token, {
      method: 'POST',
      body: JSON.stringify({
        folderId: form.folderId, tenantId: form.tenantId,
        startDate: form.startDate, endDate: form.endDate || undefined,
        rentAmount: parseFloat(form.rentAmount), depositAmount: parseFloat(form.depositAmount),
      }),
    })
    setOpen(false)
    setForm({ folderId: '', tenantId: '', startDate: '', endDate: '', rentAmount: '', depositAmount: '' })
    router.refresh()
  }

  const LeaseTable = ({ data, emptyText }: { data: any[]; emptyText: string }) => (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Box / Appartement</TableHead>
            <TableHead>Site</TableHead>
            <TableHead>Locataire</TableHead>
            <TableHead>Date d'entrée</TableHead>
            <TableHead>Date de fin</TableHead>
            <TableHead>Loyer</TableHead>
            <TableHead>Dépôt</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data?.map((lease: any) => (
            <TableRow key={lease.id}>
              <TableCell className="font-medium">{lease.folder?.name}</TableCell>
              <TableCell className="text-muted-foreground">{lease.folder?.site?.name}</TableCell>
              <TableCell>{lease.tenant?.firstName} {lease.tenant?.lastName}</TableCell>
              <TableCell>{new Date(lease.startDate).toLocaleDateString('fr-FR')}</TableCell>
              <TableCell>{lease.endDate ? new Date(lease.endDate).toLocaleDateString('fr-FR') : '-'}</TableCell>
              <TableCell>{Number(lease.rentAmount).toLocaleString('fr-FR')} €</TableCell>
              <TableCell>{Number(lease.depositAmount).toLocaleString('fr-FR')} €</TableCell>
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
        <Button onClick={() => setOpen(true)}><Plus /> Nouvelle location</Button>
      </div>
      <LeaseTable data={activeLeases} emptyText="Aucune location en cours." />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nouvelle location</DialogTitle></DialogHeader>
          <form onSubmit={createLease} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Box / Appartement</label>
              <Select value={form.folderId} onValueChange={(v) => v && setForm({ ...form, folderId: v })}>
                <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                <SelectContent>
                  {folders?.filter((f: any) => f.status === 'libre').map((f: any) => (
                    <SelectItem key={f.id} value={f.id}>{f.name} — {f.site?.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Locataire</label>
              <Select value={form.tenantId} onValueChange={(v) => v && setForm({ ...form, tenantId: v })}>
                <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                <SelectContent>
                  {tenants?.map((t: any) => (
                    <SelectItem key={t.id} value={t.id}>{t.firstName} {t.lastName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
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
            <Button type="submit">Créer la location</Button>
          </form>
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
