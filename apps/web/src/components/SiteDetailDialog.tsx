'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Card, CardContent } from '@/components/ui/card'
import { Building2, FolderKanban, Plus, Home, User, Pencil, X, Check, Loader2, Trash2, Share2 } from 'lucide-react'
import InviteDialog from './InviteDialog'
import FolderDetailDialog from './FolderDetailDialog'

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
  const [editTypes, setEditTypes] = useState<string[]>([])

  // Add folder
  const [addFolderOpen, setAddFolderOpen] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [newFolderStatus, setNewFolderStatus] = useState('libre')
  const [selectedTenantIds, setSelectedTenantIds] = useState<string[]>([])
  const [newTenantFirstName, setNewTenantFirstName] = useState('')
  const [newTenantLastName, setNewTenantLastName] = useState('')

// Inline edit folder
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null)
  const [tenants, setTenants] = useState<any[]>([])
  const [addTenantToFolder, setAddTenantToFolder] = useState('none')

  // Folder detail dialog
  const [folderDetailId, setFolderDetailId] = useState<string | null>(null)
  const [folderDetailOpen, setFolderDetailOpen] = useState(false)

  // Share dialog
  const [inviteOpen, setInviteOpen] = useState(false)

  // Confirmation dialog
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmMessage, setConfirmMessage] = useState('')
  const confirmRef = useRef<() => void>(() => {})

  useEffect(() => {
    if (!open || !siteId) return
    setLoading(true)
    apiFetchAuth(`/api/sites/${siteId}`, token)
      .then((data) => {
        setSite(data)
        setEditName(data.name)
        setEditAddress(data.address || '')
        setEditTypes(data.types || [])
      })
      .finally(() => setLoading(false))
  }, [open, siteId, token])

  useEffect(() => {
    if (addFolderOpen) loadTenants()
  }, [addFolderOpen])

  function toggleEditType(value: string) {
    setEditTypes((prev) =>
      prev.includes(value) ? prev.filter((t) => t !== value) : [...prev, value]
    )
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!site) return
    await apiFetchAuth(`/api/sites/${site.id}`, token, {
      method: 'PUT',
      body: JSON.stringify({ name: editName, address: editAddress, types: editTypes }),
    })
    setEditing(false)
    setSite({ ...site, name: editName, address: editAddress, types: editTypes })
  }

  async function handleAddFolder(e: React.FormEvent) {
    e.preventDefault()
    if (!site) return
    const folder = await apiFetchAuth('/api/folders', token, {
      method: 'POST',
      body: JSON.stringify({ name: newFolderName, siteId: site.id, status: newFolderStatus }),
    })
    for (const tenantId of selectedTenantIds) {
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
    setAddFolderOpen(false)
    setNewFolderName('')
    setNewFolderStatus('libre')
    setSelectedTenantIds([])
    setNewTenantFirstName('')
    setNewTenantLastName('')
    const updated = await apiFetchAuth(`/api/sites/${site.id}`, token)
    setSite(updated)
  }

  async function saveFolderName(folderId: string, name: string) {
    if (!name || !site) return
    await apiFetchAuth(`/api/folders/${folderId}`, token, {
      method: 'PUT',
      body: JSON.stringify({ name }),
    })
    setEditingFolderId(null)
    const updated = await apiFetchAuth(`/api/sites/${site.id}`, token)
    setSite(updated)
  }

  async function loadTenants() {
    const data = await apiFetchAuth('/api/tenants', token)
    setTenants(data)
  }

  async function startEditingFolder(folderId: string) {
    await loadTenants()
    setEditingFolderId(folderId)
  }

  async function handleFolderEdit(e: React.FormEvent<HTMLFormElement>, folderId: string) {
    e.preventDefault()
    if (!site) return
    const fd = new FormData(e.currentTarget)
    const name = (fd.get('name') as string).trim()
    const status = fd.get('status') as string

    if (name) {
      await apiFetchAuth(`/api/folders/${folderId}`, token, {
        method: 'PUT',
        body: JSON.stringify({ name, status }),
      })
    }

    setEditingFolderId(null)
    const updated = await apiFetchAuth(`/api/sites/${site.id}`, token)
    setSite(updated)
  }

  async function handleAddTenantToFolder(folderId: string, tenantId: string) {
    if (tenantId === 'none') return
    await apiFetchAuth('/api/leases', token, {
      method: 'POST',
      body: JSON.stringify({
        folderId,
        tenantId,
        startDate: new Date().toISOString().split('T')[0],
        rentAmount: 0,
        depositAmount: 0,
      }),
    })
    setAddTenantToFolder('none')
    const updated = await apiFetchAuth(`/api/sites/${site.id}`, token)
    setSite(updated)
  }

  async function handleRemoveTenant(folderId: string, leaseId: string) {
    setConfirmMessage('Retirer ce locataire du dossier ?')
    confirmRef.current = async () => {
      await apiFetchAuth(`/api/leases/${leaseId}`, token, { method: 'DELETE' })
      const updated = await apiFetchAuth(`/api/sites/${site.id}`, token)
      setSite(updated)
      setConfirmOpen(false)
    }
    setConfirmOpen(true)
  }

  async function handleDeleteFolder(folderId: string) {
    if (!site) return
    setConfirmMessage('Supprimer ce dossier ?')
    confirmRef.current = async () => {
      await apiFetchAuth(`/api/folders/${folderId}`, token, { method: 'DELETE' })
      const updated = await apiFetchAuth(`/api/sites/${site.id}`, token)
      setSite(updated)
      setConfirmOpen(false)
    }
    setConfirmOpen(true)
  }

  async function handleCreateAndSelectTenant() {
    if (!newTenantFirstName || !newTenantLastName) return
    const tenant = await apiFetchAuth('/api/tenants', token, {
      method: 'POST',
      body: JSON.stringify({ firstName: newTenantFirstName, lastName: newTenantLastName }),
    })
    setTenants((prev) => [...prev, tenant])
    setSelectedTenantIds((prev) => [...prev, tenant.id])
    setNewTenantFirstName('')
    setNewTenantLastName('')
  }

  const typeLabel = (t: string) => PROPERTY_TYPES.find((p) => p.value === t)?.label || t

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!w-[900px] !max-w-[900px] !gap-0 !p-3 overflow-y-auto" style={{ maxHeight: '90vh' }}>
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : site ? (
          <>
            <DialogHeader className="!gap-1 !pb-1">
              <div className="flex items-start justify-between pr-8">
                <div>
                  <DialogTitle className="flex items-center gap-2 text-lg">
                    <Building2 className="h-4 w-4 text-primary" />
                    {site.name}
                  </DialogTitle>
                  <DialogDescription className="!m-0 flex flex-wrap gap-1 mt-1">
                    {(site.types || []).map((t: string) => (
                      <Badge key={t} variant="outline" className="text-[10px] px-1.5 py-0 h-5">{typeLabel(t)}</Badge>
                    ))}
                  </DialogDescription>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon-sm" onClick={() => setInviteOpen(true)}>
                    <Share2 size={14} />
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => setEditing(!editing)}>
                    {editing ? <X size={14} /> : <Pencil size={14} />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-destructive hover:bg-destructive/10"
                    onClick={() => {
                      setConfirmMessage(`Supprimer définitivement le site "${site.name}" ? Tous les dossiers, locations et données associées seront perdus.`)
                      confirmRef.current = async () => {
                        await apiFetchAuth(`/api/sites/${site.id}`, token, { method: 'DELETE' })
                        setConfirmOpen(false)
                        onOpenChange(false)
                        router.refresh()
                      }
                      setConfirmOpen(true)
                    }}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
            </DialogHeader>

            {editing ? (
              <form onSubmit={handleEdit} className="space-y-2 border rounded-lg p-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Nom</label>
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} required className="h-8" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Adresse</label>
                  <Input value={editAddress} onChange={(e) => setEditAddress(e.target.value)} className="h-8" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Types de bien</label>
                  <div className="flex flex-wrap gap-1.5">
                    {PROPERTY_TYPES.map((pt) => {
                      const active = editTypes.includes(pt.value)
                      return (
                        <button
                          key={pt.value}
                          type="button"
                          onClick={() => toggleEditType(pt.value)}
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
                <Button type="submit" size="sm"><Check size={14} /> Enregistrer</Button>
              </form>
            ) : (
              <div className="text-sm leading-tight">
                {site.address && <p className="m-0">📍 {site.address}</p>}
                <p className="m-0 text-muted-foreground">
                  {site.folders?.length ?? 0} dossier(s) ·{' '}
                  {site.folders?.filter((f: any) => f.status === 'occupe').length ?? 0} occupé(s)
                </p>
                {site.address && (
                  <div className="mt-2 mb-4 overflow-hidden rounded-lg border">
                    <iframe
                      src={`https://maps.google.com/maps?q=${encodeURIComponent(site.address)}&output=embed`}
                      width="100%"
                      height="180"
                      style={{ border: 0 }}
                      allowFullScreen
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  </div>
                )}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <h3 className="font-semibold flex items-center gap-1.5 text-sm"><FolderKanban size={14} /> Dossiers</h3>
                <Button size="sm" variant="outline" onClick={() => setAddFolderOpen(true)} className="h-7 text-xs">
                  <Plus size={12} /> Nouveau dossier
                </Button>
              </div>

              <div className="overflow-y-auto max-h-[340px] pr-1">
                <div className="grid gap-2 sm:grid-cols-1 lg:grid-cols-2">
                {site.folders?.map((f: any) => {
                  const variant = f.status === 'occupe' ? 'default' as const
                    : f.status === 'en_attente' ? 'outline' as const : 'secondary' as const
                  const label = f.status === 'occupe' ? 'Occupé'
                    : f.status === 'en_attente' ? 'En attente' : 'Libre'
                  const leaseCount = f._count?.leases ?? 0
                  return (
                    <Card key={f.id} className="group overflow-hidden">
                      <CardContent className="p-3">
                        {(editing || editingFolderId === f.id) ? (
                          editingFolderId === f.id ? (
                            <form
                              onSubmit={(e) => handleFolderEdit(e, f.id)}
                              className="space-y-2"
                            >
                              <div className="flex items-center gap-1">
                                <FolderKanban size={16} className="shrink-0 text-amber-600" />
                                <input
                                  name="name"
                                  autoFocus
                                  defaultValue={f.name}
                                  className="h-7 flex-1 rounded border px-2 text-xs outline-none focus:ring-2 focus:ring-primary/50"
                                />
                                <button type="submit" className="rounded px-1.5 py-1 text-xs font-medium text-green-600 hover:bg-green-600/10">
                                  <Check size={14} />
                                </button>
                                <button type="button" onClick={() => setEditingFolderId(null)} className="rounded px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted">
                                  <X size={14} />
                                </button>
                              </div>
                              <div>
                                <label className="text-[10px] font-medium text-muted-foreground">Statut</label>
                                <select
                                  name="status"
                                  defaultValue={f.status}
                                  className="mt-0.5 h-7 w-full rounded border px-2 text-xs outline-none focus:ring-2 focus:ring-primary/50 bg-background"
                                >
                                  <option value="libre">Libre</option>
                                  <option value="occupe">Occupé</option>
                                  <option value="en_attente">En attente</option>
                                </select>
                              </div>
                              <div>
                                <label className="text-[10px] font-medium text-muted-foreground">Locataires</label>
                                <div className="mt-0.5 space-y-0.5">
                                  {f.leases?.length > 0 ? f.leases.map((l: any) => (
                                    <div key={l.id} className="flex items-center justify-between rounded border px-2 py-1 text-xs">
                                      <span className="truncate">{l.tenant.firstName} {l.tenant.lastName}</span>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveTenant(f.id, l.id)}
                                        className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium text-destructive hover:bg-destructive/10"
                                      >
                                        Retirer
                                      </button>
                                    </div>
                                  )) : (
                                    <p className="text-[10px] text-muted-foreground italic px-1">Aucun locataire</p>
                                  )}
                                </div>
                                <div className="mt-1.5 flex items-center gap-1">
                                  <select
                                    value={addTenantToFolder}
                                    onChange={(e) => setAddTenantToFolder(e.target.value)}
                                    className="h-6 flex-1 rounded border px-1.5 text-[10px] outline-none focus:ring-2 focus:ring-primary/50 bg-background"
                                  >
                                    <option value="none">Ajouter...</option>
                                    {tenants.filter((t: any) => !f.leases?.some((l: any) => l.tenantId === t.id)).map((t: any) => (
                                      <option key={t.id} value={t.id}>{t.firstName} {t.lastName}</option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => handleAddTenantToFolder(f.id, addTenantToFolder)}
                                    disabled={addTenantToFolder === 'none'}
                                    className="rounded px-1.5 py-1 text-[10px] font-medium text-primary hover:bg-primary/10 disabled:opacity-40"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            </form>
                          ) : (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault()
                                const fd = new FormData(e.currentTarget)
                                const val = (fd.get('name') as string).trim()
                                if (val) saveFolderName(f.id, val)
                              }}
                              className="flex items-center gap-1"
                            >
                              <FolderKanban size={16} className="shrink-0 text-amber-600" />
                              <input
                                name="name"
                                defaultValue={f.name}
                                onKeyDown={(e) => { if (e.key === 'Escape') setEditingFolderId(null) }}
                                onBlur={(e) => {
                                  const val = e.target.value.trim()
                                  if (val && val !== f.name) saveFolderName(f.id, val)
                                  else setEditingFolderId(null)
                                }}
                                className="h-7 flex-1 rounded border px-2 text-xs outline-none focus:ring-2 focus:ring-primary/50"
                              />
                              <button type="submit" className="rounded px-1.5 py-1 text-xs font-medium text-green-600 hover:bg-green-600/10">
                                <Check size={14} />
                              </button>
                              <button type="button" onClick={() => setEditingFolderId(null)} className="rounded px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted">
                                <X size={14} />
                              </button>
                            </form>
                          )
                        ) : (
                          <div
                            className="cursor-pointer"
                            onClick={() => { setFolderDetailId(f.id); setFolderDetailOpen(true) }}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <FolderKanban size={16} className="text-amber-600 shrink-0" />
                                <span className="text-sm font-semibold truncate">{f.name}</span>
                              </div>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <Badge variant={variant} className="text-[10px] px-1.5 py-0 h-5">{label}</Badge>
                                <button
                                  onClick={(e) => { e.stopPropagation(); startEditingFolder(f.id) }}
                                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                  <Pencil size={12} />
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleDeleteFolder(f.id) }}
                                  className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                            <div className="mt-1.5 space-y-0.5 text-xs">
                              {f.leases?.length > 0 ? f.leases.map((l: any) => (
                                <p key={l.id} className="flex items-center gap-1 text-muted-foreground truncate">
                                  <User size={11} /> {l.tenant.firstName} {l.tenant.lastName}
                                  {l.tenant.email && <span className="text-[10px]">— {l.tenant.email}</span>}
                                </p>
                              )) : (
                                <p className="italic text-muted-foreground text-[10px]">Aucun locataire</p>
                              )}
                              <p className="text-[10px] text-muted-foreground">{leaseCount} location(s)</p>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  )
                })}
                {(!site.folders || site.folders.length === 0) && (
                  <p className="col-span-full text-sm text-muted-foreground">Aucun dossier dans ce site.</p>
                )}
              </div>
            </div>
          </div>

            <Dialog open={addFolderOpen} onOpenChange={(v) => {
              if (!v) {
                setNewFolderName('')
                setNewFolderStatus('libre')
                setSelectedTenantIds([])
                setNewTenantFirstName('')
                setNewTenantLastName('')
              }
              setAddFolderOpen(v)
            }}>
              <DialogContent>
                <DialogHeader><DialogTitle>Nouveau dossier</DialogTitle></DialogHeader>
                <form onSubmit={handleAddFolder} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Nom du dossier</label>
                    <Input value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Statut</label>
                    <select
                      value={newFolderStatus}
                      onChange={(e) => setNewFolderStatus(e.target.value)}
                      className="h-9 w-full rounded border px-3 text-sm outline-none focus:ring-2 focus:ring-primary/50 bg-background"
                    >
                      <option value="libre">Libre</option>
                      <option value="occupe">Occupé</option>
                      <option value="en_attente">En attente</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Locataires</label>
                    <div className="max-h-36 overflow-y-auto space-y-1.5 rounded border p-2">
                      {tenants.length === 0 && (
                        <p className="text-xs text-muted-foreground">Aucun locataire existant</p>
                      )}
                      {tenants.map((t: any) => (
                        <label key={t.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-muted rounded px-1 py-0.5">
                          <input
                            type="checkbox"
                            checked={selectedTenantIds.includes(t.id)}
                            onChange={(e) => {
                              setSelectedTenantIds(
                                e.target.checked
                                  ? [...selectedTenantIds, t.id]
                                  : selectedTenantIds.filter((id) => id !== t.id)
                              )
                            }}
                            className="rounded"
                          />
                          {t.firstName} {t.lastName}
                        </label>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="Prénom"
                        value={newTenantFirstName}
                        onChange={(e) => setNewTenantFirstName(e.target.value)}
                        className="h-8 text-xs"
                      />
                      <Input
                        placeholder="Nom"
                        value={newTenantLastName}
                        onChange={(e) => setNewTenantLastName(e.target.value)}
                        className="h-8 text-xs"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleCreateAndSelectTenant}
                        disabled={!newTenantFirstName || !newTenantLastName}
                      >
                        +
                      </Button>
                    </div>
                    <p className="text-[10px] text-muted-foreground">Saisis un prénom/nom et clique + pour créer et sélectionner un nouveau locataire</p>
                  </div>
                  <Button type="submit">Créer</Button>
                </form>
              </DialogContent>
            </Dialog>


            <FolderDetailDialog
              folderId={folderDetailId}
              open={folderDetailOpen}
              onOpenChange={setFolderDetailOpen}
              token={token}
            />

            <InviteDialog
              siteId={site.id}
              open={inviteOpen}
              onOpenChange={setInviteOpen}
              token={token}
            />

            <Dialog open={confirmOpen} onOpenChange={(v) => { if (!v) setConfirmOpen(false) }}>
              <DialogContent showCloseButton={false} className="sm:max-w-sm">
                <DialogHeader>
                  <DialogTitle>Confirmation</DialogTitle>
                  <DialogDescription>{confirmMessage}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setConfirmOpen(false)}>Annuler</Button>
                  <Button variant="destructive" onClick={() => confirmRef.current()}>Confirmer</Button>
                </DialogFooter>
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
