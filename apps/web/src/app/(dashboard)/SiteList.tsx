'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Building2, Plus } from 'lucide-react'
import SiteDetailDialog from '@/components/SiteDetailDialog'

const PROPERTY_TYPES = [
  { value: 'APPARTEMENT', label: 'Appartement' },
  { value: 'MAISON', label: 'Maison' },
  { value: 'STUDIO', label: 'Studio' },
  { value: 'COMMERCIAL', label: 'Local commercial' },
  { value: 'BUREAU', label: 'Bureau' },
  { value: 'PARKING', label: 'Parking' },
  { value: 'TERRAIN', label: 'Terrain' },
  { value: 'AUTRE', label: 'Autre' },
] as const

export default function SiteList({ sites, token }: { sites: any[]; token: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [type, setType] = useState('APPARTEMENT')

  const [detailId, setDetailId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  async function createSite(e: React.FormEvent) {
    e.preventDefault()
    await apiFetchAuth('/api/sites', token, {
      method: 'POST',
      body: JSON.stringify({ name, address, type }),
    })
    setOpen(false)
    setName('')
    setAddress('')
    setType('APPARTEMENT')
    router.refresh()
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
              <label className="text-sm font-medium">Type de bien</label>
              <Select value={type} onValueChange={(v) => v && setType(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROPERTY_TYPES.map((pt) => (
                    <SelectItem key={pt.value} value={pt.value}>{pt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit">Créer</Button>
          </form>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sites?.map((site: any) => (
          <Card
            key={site.id}
            className="cursor-pointer transition-shadow hover:shadow-md"
            onClick={() => { setDetailId(site.id); setDetailOpen(true) }}
          >
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
              <Building2 className="h-6 w-6 text-primary" />
              <div>
                <CardTitle className="text-base">{site.name}</CardTitle>
                {site.address && <p className="text-sm text-muted-foreground">{site.address}</p>}
              </div>
            </CardHeader>
            <CardContent className="flex items-center gap-2">
              <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {typeLabel(site.type)}
              </span>
              <p className="text-xs text-muted-foreground">{site._count?.folders ?? 0} dossier(s)</p>
            </CardContent>
          </Card>
        ))}
        {(!sites || sites.length === 0) && (
          <p className="col-span-full text-muted-foreground">Aucun site pour le moment.</p>
        )}
      </div>

      <SiteDetailDialog
        siteId={detailId}
        open={detailOpen}
        onOpenChange={(v) => { setDetailOpen(v); if (!v) { router.refresh() } }}
        token={token}
      />
    </div>
  )
}
