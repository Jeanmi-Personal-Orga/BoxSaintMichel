'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Building2, Plus } from 'lucide-react'

export default function SiteList({ sites, token }: { sites: any[]; token: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')

  async function createSite(e: React.FormEvent) {
    e.preventDefault()
    await apiFetchAuth('/api/sites', token, {
      method: 'POST',
      body: JSON.stringify({ name, address }),
    })
    setOpen(false)
    setName('')
    setAddress('')
    router.refresh()
  }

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
            <Button type="submit">Créer</Button>
          </form>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sites?.map((site: any) => (
          <Card key={site.id}>
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
              <Building2 className="h-6 w-6 text-primary" />
              <div>
                <CardTitle className="text-base">{site.name}</CardTitle>
                {site.address && <p className="text-sm text-muted-foreground">{site.address}</p>}
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">{site._count?.folders ?? 0} dossier(s)</p>
            </CardContent>
          </Card>
        ))}
        {(!sites || sites.length === 0) && (
          <p className="col-span-full text-muted-foreground">Aucun site pour le moment.</p>
        )}
      </div>
    </div>
  )
}
