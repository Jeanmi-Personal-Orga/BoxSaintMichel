'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { FolderKanban, Plus, Home, Pencil, Trash2, Camera } from 'lucide-react'
import FolderDetailDialog from '@/components/FolderDetailDialog'

export default function FolderList({ folders, sites, token }: { folders: any[]; sites: any[]; token: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [siteId, setSiteId] = useState('')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [editFolder, setEditFolder] = useState<any>(null)
  const [editName, setEditName] = useState('')
  const [editStatus, setEditStatus] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const confirmRef = useRef<() => void>(() => {})

  async function uploadPhoto(folderId: string, file: File) {
    const reader = new FileReader()
    reader.onload = async () => {
      await apiFetchAuth(`/api/folders/${folderId}`, token, {
        method: 'PUT',
        body: JSON.stringify({ photo: reader.result }),
      })
      router.refresh()
    }
    reader.readAsDataURL(file)
  }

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

  async function saveFolder() {
    if (!editFolder) return
    await apiFetchAuth(`/api/folders/${editFolder.id}`, token, {
      method: 'PUT',
      body: JSON.stringify({ name: editName, status: editStatus }),
    })
    setEditFolder(null)
    router.refresh()
  }

  function handleDelete(folderId: string) {
    confirmRef.current = async () => {
      await apiFetchAuth(`/api/folders/${folderId}`, token, { method: 'DELETE' })
      setConfirmDelete(null)
      router.refresh()
    }
    setConfirmDelete(folderId)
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

      <Dialog open={!!editFolder} onOpenChange={(v) => { if (!v) setEditFolder(null) }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Modifier le dossier</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Nom</label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Statut</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className="h-9 w-full rounded border px-3 text-sm outline-none focus:ring-2 focus:ring-primary/50 bg-background"
              >
                <option value="libre">Libre</option>
                <option value="occupe">Occupé</option>
                <option value="en_attente">En attente</option>
              </select>
            </div>
            <Button onClick={saveFolder}>Enregistrer</Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {folders?.map((f: any) => (
          <Card key={f.id} className="cursor-pointer transition-shadow hover:shadow-md overflow-hidden" onClick={() => { setDetailId(f.id); setDetailOpen(true) }}>
            {f.photo ? (
              <div className="relative group h-32 bg-muted">
                <img src={f.photo} alt="" className="h-full w-full object-cover" />
                <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/30">
                  <label className="cursor-pointer rounded-full bg-white/0 p-2 transition-colors group-hover:bg-white/90" onClick={(e) => e.stopPropagation()}>
                    <Camera size={16} className="text-white/0 transition-colors group-hover:text-gray-700" />
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadPhoto(f.id, file); e.target.value = '' }} />
                  </label>
                </div>
              </div>
            ) : (
              <div className="flex h-20 items-center justify-center bg-muted/30">
                <label className="cursor-pointer rounded-full p-2 hover:bg-muted transition-colors" onClick={(e) => e.stopPropagation()}>
                  <Camera size={18} className="text-muted-foreground" />
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadPhoto(f.id, file); e.target.value = '' }} />
                </label>
              </div>
            )}
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
              <FolderKanban className="h-6 w-6 text-amber-600" />
              <div className="flex-1 min-w-0">
                <CardTitle className="text-base truncate">{f.name}</CardTitle>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Home size={12} /> {f.site?.name}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Badge variant={variant(f.status)}>{label(f.status)}</Badge>
                <button onClick={(e) => { e.stopPropagation(); setEditFolder(f); setEditName(f.name); setEditStatus(f.status) }} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <Pencil size={14} />
                </button>
                <button onClick={(e) => { e.stopPropagation(); handleDelete(f.id) }} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 size={14} />
                </button>
              </div>
            </CardHeader>
          </Card>
        ))}
        {(!folders || folders.length === 0) && (
          <p className="col-span-full text-muted-foreground">Aucun dossier.</p>
        )}
      </div>

      <FolderDetailDialog
        folderId={detailId}
        open={detailOpen}
        onOpenChange={(v) => { setDetailOpen(v); if (!v) { setDetailId(null); router.refresh() } }}
        token={token}
      />

      <Dialog open={!!confirmDelete} onOpenChange={(v) => { if (!v) setConfirmDelete(null) }}>
        <DialogContent showCloseButton={false} className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirmation</DialogTitle>
            <DialogDescription>Supprimer ce dossier ?</DialogDescription>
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
