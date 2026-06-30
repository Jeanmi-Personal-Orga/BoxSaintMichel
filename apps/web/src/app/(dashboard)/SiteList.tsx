'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Building2, Plus, X, Trash2, Loader2 } from 'lucide-react'
import SiteDetailDialog from '@/components/SiteDetailDialog'

const PROPERTY_TYPES = [
  { value: 'APPARTEMENT', label: 'Appartement' },
  { value: 'MAISON', label: 'Maison' },
  { value: 'STUDIO', label: 'Studio' },
  { value: 'COMMERCIAL', label: 'Local commercial' },
  { value: 'BUREAU', label: 'Bureau' },
  { value: 'PARKING', label: 'Parking' },
  { value: 'TERRAIN', label: 'Terrain' },
  { value: 'BOX', label: 'Box' },
  { value: 'AUTRE', label: 'Autre' },
] as const

export default function SiteList({ sites, token }: { sites: any[]; token: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [types, setTypes] = useState<string[]>(['APPARTEMENT'])

  const [detailId, setDetailId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  // Delete confirmation
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const deleteTarget = useRef<{ id: string; name: string } | null>(null)

  function toggleType(value: string) {
    setTypes((prev) =>
      prev.includes(value) ? prev.filter((t) => t !== value) : [...prev, value]
    )
  }

  async function createSite(e: React.FormEvent) {
    e.preventDefault()
    await apiFetchAuth('/api/sites', token, {
      method: 'POST',
      body: JSON.stringify({ name, address, types: types.length ? types : ['AUTRE'] }),
    })
    setOpen(false)
    setName('')
    setAddress('')
    setTypes(['APPARTEMENT'])
    router.refresh()
  }

  async function handleDelete() {
    if (!deleteTarget.current) return
    setDeleting(true)
    try {
      await apiFetchAuth(`/api/sites/${deleteTarget.current.id}`, token, { method: 'DELETE' })
      setDeleteOpen(false)
      router.refresh()
    } catch {
      setDeleting(false)
    }
  }

  const typeLabel = (t: string) => PROPERTY_TYPES.find((p) => p.value === t)?.label || t

  return (
    <div>
      <div className="mb-6 flex gap-2">
        <Button onClick={() => setOpen(true)}><Plus /> Nouveau site</Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouveau site</DialogTitle>
          </DialogHeader>
          <form onSubmit={createSite} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Nom</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Adresse</label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Types de bien</label>
              <div className="flex flex-wrap gap-1.5">
                {PROPERTY_TYPES.map((pt) => {
                  const active = types.includes(pt.value)
                  return (
                    <button
                      key={pt.value}
                      type="button"
                      onClick={() => toggleType(pt.value)}
                      className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background text-muted-foreground border-input hover:border-primary/50'
                      }`}
                    >
                      {pt.label}
                      {active && <X size={12} className="ml-1 inline" />}
                    </button>
                  )
                })}
              </div>
            </div>
            <Button type="submit">Créer</Button>
          </form>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sites?.map((site: any) => (
          <Card
            key={site.id}
            className="group cursor-pointer transition-shadow hover:shadow-md"
            onClick={() => { setDetailId(site.id); setDetailOpen(true) }}
          >
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
              <Building2 className="h-6 w-6 text-primary" />
              <div className="flex-1 min-w-0">
                <CardTitle className="text-base">{site.name}</CardTitle>
                {site.address && <p className="text-sm text-muted-foreground">{site.address}</p>}
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  deleteTarget.current = { id: site.id, name: site.name }
                  setDeleteOpen(true)
                }}
                className="rounded p-1.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 size={14} />
              </button>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-1.5">
              {(site.types || []).map((t: string) => (
                <span
                  key={t}
                  className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                >
                  {typeLabel(t)}
                </span>
              ))}
              <p className="text-xs text-muted-foreground ml-auto">{site._count?.folders ?? 0} dossier(s)</p>
            </CardContent>
          </Card>
        ))}
        {(!sites || sites.length === 0) && (
          <p className="col-span-full text-muted-foreground">Aucun site pour le moment.</p>
        )}
      </div>

      <Dialog open={deleteOpen} onOpenChange={(v) => { if (!v) setDeleteOpen(false) }}>
        <DialogContent showCloseButton={false} className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Supprimer le site</DialogTitle>
            <DialogDescription>
              Êtes-vous sûr de vouloir supprimer <strong>{deleteTarget.current?.name}</strong> ?<br />
              Tous les dossiers, locations et données associées seront définitivement perdus.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={deleting}>Annuler</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 size={14} className="animate-spin mr-1" />}
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SiteDetailDialog
        siteId={detailId}
        open={detailOpen}
        onOpenChange={(v) => { setDetailOpen(v); if (!v) { router.refresh() } }}
        token={token}
      />
    </div>
  )
}
