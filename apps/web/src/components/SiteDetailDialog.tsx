'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Card, CardContent } from '@/components/ui/card'
import { Building2, FolderKanban, Plus, Home, User, Pencil, X, Check, Loader2 } from 'lucide-react'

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

export default function SiteDetailDialog({
  siteId, open, onOpenChange, token,
}: {
  siteId: string | null; open: boolean; onOpenChange: (v: boolean) => void; token: string
}) {
  const router = useRouter()
  const [site, setSite] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  // Edit mode
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [editType, setEditType] = useState('')

  // Add folder
  const [addFolderOpen, setAddFolderOpen] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')

  // Add tenant (create folder + lease in one)
  const [addTenantOpen, setAddTenantOpen] = useState(false)
  const [allTenants, setAllTenants] = useState<any[]>([])
  const [selectedTenantIds, setSelectedTenantIds] = useState<string[]>([])
  const [showNewTenantForm, setShowNewTenantForm] = useState(false)
  const [newTenant, setNewTenant] = useState({ firstName: '', lastName: '', phone: '', email: '' })
  const [newFolderNameForTenant, setNewFolderNameForTenant] = useState('')

  useEffect(() => {
    if (!open || !siteId) return
    setLoading(true)
    apiFetchAuth(`/api/sites/${siteId}`, token)
      .then((data) => {
        setSite(data)
        setEditName(data.name)
        setEditAddress(data.address || '')
        setEditType(data.type)
      })
      .finally(() => setLoading(false))
  }, [open, siteId, token])

  useEffect(() => {
    if (!addTenantOpen) return
    apiFetchAuth('/api/tenants', token).then(setAllTenants)
    setSelectedTenantIds([])
    setShowNewTenantForm(false)
    setNewTenant({ firstName: '', lastName: '', phone: '', email: '' })
    setNewFolderNameForTenant('')
  }, [addTenantOpen, token])

  function toggleTenant(id: string) {
    setSelectedTenantIds((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    )
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!site) return
    await apiFetchAuth(`/api/sites/${site.id}`, token, {
      method: 'PUT',
      body: JSON.stringify({ name: editName, address: editAddress, type: editType }),
    })
    setEditing(false)
    setSite({ ...site, name: editName, address: editAddress, type: editType })
  }

  async function handleAddFolder(e: React.FormEvent) {
    e.preventDefault()
    if (!site) return
    await apiFetchAuth('/api/folders', token, {
      method: 'POST',
      body: JSON.stringify({ name: newFolderName, siteId: site.id }),
    })
    setAddFolderOpen(false)
    setNewFolderName('')
    const updated = await apiFetchAuth(`/api/sites/${site.id}`, token)
    setSite(updated)
  }

  async function handleAddTenant(e: React.FormEvent) {
    e.preventDefault()
    if (!site) return
    const tenantIds = [...selectedTenantIds]

    if (newTenant.firstName && newTenant.lastName) {
      const created = await apiFetchAuth('/api/tenants', token, {
        method: 'POST',
        body: JSON.stringify(newTenant),
      })
      tenantIds.push(created.id)
    }

    if (tenantIds.length === 0) return

    const folderName = newFolderNameForTenant || (tenantIds.length === 1
      ? allTenants.find((t) => t.id === tenantIds[0])?.firstName + ' ' + allTenants.find((t) => t.id === tenantIds[0])?.lastName
      : `Location ${site.folders.length + 1}`)
    const folder = await apiFetchAuth('/api/folders', token, {
      method: 'POST',
      body: JSON.stringify({ name: folderName, siteId: site.id }),
    })

    for (const tenantId of tenantIds) {
      await apiFetchAuth('/api/leases', token, {
        method: 'POST',
        body: JSON.stringify({
          folderId: folder.id,
          tenantId,
          startDate: new Date().toISOString().split('T')[0],
          rentAmount: 0,
          depositAmount: 0,
        }),
      })
    }

    setAddTenantOpen(false)
    setSelectedTenantIds([])
    setShowNewTenantForm(false)
    setNewTenant({ firstName: '', lastName: '', phone: '', email: '' })
    setNewFolderNameForTenant('')
    const updated = await apiFetchAuth(`/api/sites/${site.id}`, token)
    setSite(updated)
  }

  const typeLabel = (t: string) => PROPERTY_TYPES.find((p) => p.value === t)?.label || t

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[95vh] overflow-y-auto" style={{ width: 'calc(100vw - 200px)', maxWidth: 'calc(100vw - 200px)' }}>
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : site ? (
          <>
            <DialogHeader>
              <div className="flex items-start justify-between">
                <div>
                  <DialogTitle className="flex items-center gap-2 text-xl">
                    <Building2 className="h-5 w-5 text-primary" />
                    {site.name}
                  </DialogTitle>
                  <DialogDescription>
                    <Badge variant="outline" className="mt-1">{typeLabel(site.type)}</Badge>
                  </DialogDescription>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setEditing(!editing)}>
                  {editing ? <X size={18} /> : <Pencil size={18} />}
                </Button>
              </div>
            </DialogHeader>

            {editing ? (
              <form onSubmit={handleEdit} className="space-y-4 border rounded-lg p-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Nom</label>
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Adresse</label>
                  <Input value={editAddress} onChange={(e) => setEditAddress(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Type de bien</label>
                  <Select value={editType} onValueChange={(v) => v && setEditType(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PROPERTY_TYPES.map((pt) => (
                        <SelectItem key={pt.value} value={pt.value}>{pt.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit"><Check /> Enregistrer</Button>
              </form>
            ) : (
              <div className="space-y-1 text-sm">
                {site.address && <p>📍 {site.address}</p>}
                <p className="text-muted-foreground">
                  {site.folders?.length ?? 0} dossier(s) ·{' '}
                  {site.folders?.filter((f: any) => f.status === 'occupe').length ?? 0} occupé(s)
                </p>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold flex items-center gap-2"><FolderKanban size={16} /> Dossiers</h3>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setAddTenantOpen(true)}>
                    <User size={14} /> Ajouter locataire
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setAddFolderOpen(true)}>
                    <Plus size={14} /> Nouveau dossier
                  </Button>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {site.folders?.map((f: any) => {
                  const tenant = f.leases?.[0]?.tenant
                  const variant = f.status === 'occupe' ? 'default' as const
                    : f.status === 'en_attente' ? 'outline' as const : 'secondary' as const
                  const label = f.status === 'occupe' ? 'Occupé'
                    : f.status === 'en_attente' ? 'En attente' : 'Libre'
                  return (
                    <Card key={f.id} className="overflow-hidden">
                      <CardContent className="p-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <FolderKanban size={16} className="text-amber-600 shrink-0" />
                            <span className="text-sm font-medium">{f.name}</span>
                          </div>
                          <Badge variant={variant} className="text-[10px]">{label}</Badge>
                        </div>
                        <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                          {tenant ? (
                            <p className="flex items-center gap-1"><User size={12} /> {tenant.firstName} {tenant.lastName}</p>
                          ) : (
                            <p className="italic">Aucun locataire</p>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
                {(!site.folders || site.folders.length === 0) && (
                  <p className="col-span-full text-sm text-muted-foreground">Aucun dossier dans ce site.</p>
                )}
              </div>
            </div>

            <Dialog open={addFolderOpen} onOpenChange={setAddFolderOpen}>
              <DialogContent>
                <DialogHeader><DialogTitle>Nouveau dossier</DialogTitle></DialogHeader>
                <form onSubmit={handleAddFolder} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Nom du dossier</label>
                    <Input value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} required />
                  </div>
                  <Button type="submit">Créer</Button>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={addTenantOpen} onOpenChange={setAddTenantOpen}>
              <DialogContent className="max-w-lg">
                <DialogHeader><DialogTitle>Ajouter un locataire</DialogTitle></DialogHeader>
                <form onSubmit={handleAddTenant} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Locataires existants</label>
                    {allTenants.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Aucun locataire existant.</p>
                    ) : (
                      <div className="max-h-40 space-y-1 overflow-y-auto rounded border p-2">
                        {allTenants.map((t: any) => (
                          <label
                            key={t.id}
                            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted"
                          >
                            <input
                              type="checkbox"
                              checked={selectedTenantIds.includes(t.id)}
                              onChange={() => toggleTenant(t.id)}
                              className="h-4 w-4 rounded border-gray-300 text-primary accent-primary"
                            />
                            {t.firstName} {t.lastName}
                            {t.email && <span className="text-muted-foreground">— {t.email}</span>}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowNewTenantForm(!showNewTenantForm)}
                      className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      <Plus size={14} /> {showNewTenantForm ? 'Annuler' : 'Créer un nouveau locataire'}
                    </button>
                  </div>

                  {showNewTenantForm && (
                    <div className="space-y-3 rounded border p-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Prénom</label>
                          <Input value={newTenant.firstName} onChange={(e) => setNewTenant({ ...newTenant, firstName: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Nom</label>
                          <Input value={newTenant.lastName} onChange={(e) => setNewTenant({ ...newTenant, lastName: e.target.value })} />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Téléphone</label>
                          <Input value={newTenant.phone} onChange={(e) => setNewTenant({ ...newTenant, phone: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Email</label>
                          <Input type="email" value={newTenant.email} onChange={(e) => setNewTenant({ ...newTenant, email: e.target.value })} />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-sm font-medium">Nom du dossier</label>
                    <Input value={newFolderNameForTenant} onChange={(e) => setNewFolderNameForTenant(e.target.value)} placeholder="Laissez vide pour auto-générer" />
                  </div>
                  <Button type="submit" disabled={selectedTenantIds.length === 0 && (!newTenant.firstName || !newTenant.lastName)}>
                    Ajouter
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </>
        ) : (
          <p className="py-8 text-center text-muted-foreground">Site introuvable.</p>
        )}
      </DialogContent>
    </Dialog>
  )
}
