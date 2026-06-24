'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { FolderKanban, Plus, Home } from 'lucide-react'

export default function FolderList({ folders, sites, token }: { folders: any[]; sites: any[]; token: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [siteId, setSiteId] = useState('')

  async function createFolder(e: React.FormEvent) {
    e.preventDefault()
    await apiFetchAuth('/api/folders', token, {
      method: 'POST',
      body: JSON.stringify({ name, siteId }),
    })
    setOpen(false)
    setName('')
    setSiteId('')
    router.refresh()
  }

  const variant = (status: string) =>
    status === 'occupe' ? 'default' as const : status === 'en_attente' ? 'outline' as const : 'secondary' as const

  const label = (status: string) =>
    status === 'occupe' ? 'Occupé' : status === 'en_attente' ? 'En attente' : 'Libre'

  return (
    <div>
      <div className="mb-6 flex gap-2">
        <Button onClick={() => setOpen(true)}><Plus /> Nouveau dossier</Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouveau dossier</DialogTitle>
          </DialogHeader>
          <form onSubmit={createFolder} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Nom</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Site</label>
              <Select value={siteId} onValueChange={(v) => v && setSiteId(v)}>
                <SelectTrigger><SelectValue placeholder="Sélectionner un site" /></SelectTrigger>
                <SelectContent>
                  {sites?.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit">Créer</Button>
          </form>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {folders?.map((f: any) => (
          <Card key={f.id}>
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
              <FolderKanban className="h-6 w-6 text-amber-600" />
              <div className="flex-1">
                <CardTitle className="text-base">{f.name}</CardTitle>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Home size={12} /> {f.site?.name}
                </p>
              </div>
              <Badge variant={variant(f.status)}>{label(f.status)}</Badge>
            </CardHeader>
          </Card>
        ))}
        {(!folders || folders.length === 0) && (
          <p className="col-span-full text-muted-foreground">Aucun dossier.</p>
        )}
      </div>
    </div>
  )
}
