'use client'

import { useState, useEffect, useRef } from 'react'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Card, CardContent } from '@/components/ui/card'
import { FolderKanban, Home, User, Euro, Calendar, FileText, Download, Upload, Phone, Mail, Image, X, ChevronLeft, ChevronRight, Pencil, Lock } from 'lucide-react'

function PhotoGallery({ photos, onAdd, onRemove }: { photos: string[]; onAdd: (file: File) => void; onRemove: (index: number) => void }) {
  const [lightbox, setLightbox] = useState<number | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {photos.map((photo, i) => (
          <div key={i} className="group relative">
            <img
              src={photo}
              alt=""
              className="h-20 w-20 cursor-pointer rounded-lg object-cover ring-1 ring-foreground/10"
              onClick={() => setLightbox(i)}
            />
            <button
              onClick={() => onRemove(i)}
              className="absolute -top-1.5 -right-1.5 rounded-full bg-destructive p-0.5 text-destructive-foreground opacity-0 transition-opacity group-hover:opacity-100"
            >
              <X size={12} />
            </button>
          </div>
        ))}
        {photos.length < 4 && (
          <button
            onClick={() => inputRef.current?.click()}
            className="flex h-20 w-20 items-center justify-center rounded-lg border-2 border-dashed text-muted-foreground hover:bg-muted/50 transition-colors"
          >
            <Image size={20} />
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) { onAdd(file); e.target.value = '' }
        }}
      />

      {lightbox !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80" onClick={() => setLightbox(null)}>
          <button onClick={(e) => { e.stopPropagation(); setLightbox(Math.max(0, lightbox - 1)) }} className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/20 p-2 text-white hover:bg-white/30" disabled={lightbox === 0}>
            <ChevronLeft size={24} />
          </button>
          <img src={photos[lightbox]} alt="" className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
          <button onClick={(e) => { e.stopPropagation(); setLightbox(Math.min(photos.length - 1, lightbox + 1)) }} className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/20 p-2 text-white hover:bg-white/30" disabled={lightbox === photos.length - 1}>
            <ChevronRight size={24} />
          </button>
          <button onClick={() => setLightbox(null)} className="absolute right-4 top-4 rounded-full bg-white/20 p-2 text-white hover:bg-white/30">
            <X size={20} />
          </button>
        </div>
      )}
    </>
  )
}

export default function FolderDetailDialog({
  folderId, open, onOpenChange, token,
}: {
  folderId: string | null; open: boolean; onOpenChange: (v: boolean) => void; token: string
}) {
  const [folder, setFolder] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [uploadingPdfId, setUploadingPdfId] = useState<string | null>(null)
  const [editingLease, setEditingLease] = useState<any>(null)
  const [editForm, setEditForm] = useState({ startDate: '', endDate: '', rentAmount: '', depositAmount: '' })
  const [pdfLockDialog, setPdfLockDialog] = useState<string | null>(null)
  const [pdfUnlockId, setPdfUnlockId] = useState<string | null>(null)
  const [unlockCode, setUnlockCode] = useState('')
  const [unlockedPdfId, setUnlockedPdfId] = useState<string | null>(null)
  const [unlockedPdfData, setUnlockedPdfData] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !folderId) { setFolder(null); setEditingLease(null); setPdfLockDialog(null); setPdfUnlockId(null); setUnlockedPdfId(null); setUnlockedPdfData(null); return }
    setLoading(true)
    apiFetchAuth(`/api/folders/${folderId}`, token)
      .then(setFolder)
      .finally(() => setLoading(false))
  }, [open, folderId, token])

  async function uploadPdf(leaseId: string, file: File) {
    setUploadingPdfId(leaseId)
    const reader = new FileReader()
    reader.onload = async () => {
      await apiFetchAuth(`/api/leases/${leaseId}/pdf`, token, {
        method: 'PUT',
        body: JSON.stringify({ pdf: reader.result }),
      })
      const updated = await apiFetchAuth(`/api/folders/${folderId}`, token)
      setFolder(updated)
      setUploadingPdfId(null)
    }
    reader.readAsDataURL(file)
  }

  async function addPhoto(leaseId: string, file: File) {
    const lease = folder.leases.find((l: any) => l.id === leaseId)
    if (!lease || (lease.photos?.length || 0) >= 4) return
    const reader = new FileReader()
    reader.onload = async () => {
      const photos = [...(lease.photos || []), reader.result]
      await apiFetchAuth(`/api/leases/${leaseId}/photos`, token, {
        method: 'PUT',
        body: JSON.stringify({ photos }),
      })
      const updated = await apiFetchAuth(`/api/folders/${folderId}`, token)
      setFolder(updated)
    }
    reader.readAsDataURL(file)
  }

  async function removePhoto(leaseId: string, index: number) {
    const lease = folder.leases.find((l: any) => l.id === leaseId)
    if (!lease) return
    const photos = (lease.photos || []).filter((_: any, i: number) => i !== index)
    await apiFetchAuth(`/api/leases/${leaseId}/photos`, token, {
      method: 'PUT',
      body: JSON.stringify({ photos }),
    })
    const updated = await apiFetchAuth(`/api/folders/${folderId}`, token)
    setFolder(updated)
  }

  function downloadPdf(base64: string, fileName: string) {
    const a = document.createElement('a')
    a.href = base64
    a.download = fileName
    a.click()
  }

  function openEditLease(l: any) {
    setEditForm({
      startDate: new Date(l.startDate).toISOString().split('T')[0],
      endDate: l.endDate ? new Date(l.endDate).toISOString().split('T')[0] : '',
      rentAmount: String(l.rentAmount),
      depositAmount: String(l.depositAmount),
    })
    setEditingLease(l)
  }

  async function saveEditLease() {
    if (!editingLease) return
    await apiFetchAuth(`/api/leases/${editingLease.id}`, token, {
      method: 'PUT',
      body: JSON.stringify({
        startDate: editForm.startDate,
        endDate: editForm.endDate || null,
        rentAmount: parseFloat(editForm.rentAmount),
        depositAmount: parseFloat(editForm.depositAmount),
      }),
    })
    setEditingLease(null)
    const updated = await apiFetchAuth(`/api/folders/${folderId}`, token)
    setFolder(updated)
  }

  async function setPdfLock(leaseId: string, code: string) {
    if (!/^\d{6}$/.test(code)) return
    await apiFetchAuth(`/api/leases/${leaseId}/pdf-code`, token, {
      method: 'POST',
      body: JSON.stringify({ code }),
    })
    setPdfLockDialog(null)
    const updated = await apiFetchAuth(`/api/folders/${folderId}`, token)
    setFolder(updated)
  }

  async function unlockPdf(leaseId: string) {
    try {
      const data = await apiFetchAuth(`/api/leases/${leaseId}/verify-pdf-code`, token, {
        method: 'POST',
        body: JSON.stringify({ code: unlockCode }),
      })
      setUnlockedPdfId(leaseId)
      setUnlockedPdfData(data.pdfs || [])
      setUnlockCode('')
    } catch {
      alert('Code invalide')
    }
  }

  async function addPdf(leaseId: string, file: File) {
    const lease = folder.leases.find((l: any) => l.id === leaseId)
    if (!lease) return
    const reader = new FileReader()
    reader.onload = async () => {
      const pdfs = [...(lease.pdfs || []), { name: file.name, data: reader.result }]
      await apiFetchAuth(`/api/leases/${leaseId}/pdfs`, token, {
        method: 'PUT',
        body: JSON.stringify({ pdfs }),
      })
      const updated = await apiFetchAuth(`/api/folders/${folderId}`, token)
      setFolder(updated)
    }
    reader.readAsDataURL(file)
  }

  async function removePdf(leaseId: string, index: number) {
    const lease = folder.leases.find((l: any) => l.id === leaseId)
    if (!lease) return
    const pdfs = (lease.pdfs || []).filter((_: any, i: number) => i !== index)
    await apiFetchAuth(`/api/leases/${leaseId}/pdfs`, token, {
      method: 'PUT',
      body: JSON.stringify({ pdfs }),
    })
    const updated = await apiFetchAuth(`/api/folders/${folderId}`, token)
    setFolder(updated)
  }

  const formatDate = (d: string) => new Date(d).toLocaleDateString('fr-FR')
  const variant = (status: string) =>
    status === 'occupe' ? 'default' as const : status === 'en_attente' ? 'outline' as const : 'secondary' as const
  const statusLabel = (status: string) =>
    status === 'occupe' ? 'Occupé' : status === 'en_attente' ? 'En attente' : 'Libre'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!w-[750px] !max-w-[750px] overflow-y-auto" style={{ maxHeight: '90vh' }}>
        {loading ? (
          <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
        ) : folder ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg">
                <FolderKanban className="h-5 w-5 text-amber-600" />
                {folder.name}
              </DialogTitle>
              <DialogDescription className="flex items-center gap-2">
                <Badge variant={variant(folder.status)} className="text-[10px]">{statusLabel(folder.status)}</Badge>
                {folder.site && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Home size={12} /> {folder.site.name}{folder.site.address ? ` — ${folder.site.address}` : ''}
                  </span>
                )}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold mb-2 flex items-center gap-1.5"><FileText size={14} /> Locations</h3>
                {folder.leases?.length > 0 ? (
                  <div className="space-y-3">
                    {folder.leases.map((l: any) => (
                      <Card key={l.id}>
                        {editingLease?.id === l.id ? (
                          <CardContent className="p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">Modifier le bail</span>
                              <div className="flex items-center gap-1">
                                <Button size="xs" variant="outline" onClick={() => setEditingLease(null)}>Annuler</Button>
                                <Button size="xs" onClick={saveEditLease}>Enregistrer</Button>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1">
                                <label className="text-[10px] font-medium text-muted-foreground">Date d'entrée</label>
                                <input type="date" value={editForm.startDate} onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })} className="h-7 w-full rounded border px-2 text-xs outline-none focus:ring-2 focus:ring-primary/50" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[10px] font-medium text-muted-foreground">Date de fin</label>
                                <input type="date" value={editForm.endDate} onChange={(e) => setEditForm({ ...editForm, endDate: e.target.value })} className="h-7 w-full rounded border px-2 text-xs outline-none focus:ring-2 focus:ring-primary/50" />
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1">
                                <label className="text-[10px] font-medium text-muted-foreground">Loyer (€)</label>
                                <input type="number" step="0.01" value={editForm.rentAmount} onChange={(e) => setEditForm({ ...editForm, rentAmount: e.target.value })} className="h-7 w-full rounded border px-2 text-xs outline-none focus:ring-2 focus:ring-primary/50" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[10px] font-medium text-muted-foreground">Dépôt (€)</label>
                                <input type="number" step="0.01" value={editForm.depositAmount} onChange={(e) => setEditForm({ ...editForm, depositAmount: e.target.value })} className="h-7 w-full rounded border px-2 text-xs outline-none focus:ring-2 focus:ring-primary/50" />
                              </div>
                            </div>
                          </CardContent>
                        ) : (
                        <CardContent className="p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">Bail</span>
                            <div className="flex items-center gap-1">
                              <Badge variant={l.endDate ? 'secondary' : 'default'} className="text-[10px]">
                                {l.endDate ? 'Terminé' : 'En cours'}
                              </Badge>
                              <button onClick={() => openEditLease(l)} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                                <Pencil size={12} />
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1"><Calendar size={11} /> {formatDate(l.startDate)}</span>
                            {l.endDate && <span className="flex items-center gap-1"><Calendar size={11} /> {formatDate(l.endDate)}</span>}
                            <span className="flex items-center gap-1"><Euro size={11} /> {Number(l.rentAmount).toLocaleString('fr-FR')} €</span>
                          </div>
                          {l.tenant && (
                            <div className="rounded-lg bg-muted/50 p-2 text-sm">
                              <p className="font-medium flex items-center gap-1.5"><User size={13} /> {l.tenant.firstName} {l.tenant.lastName}</p>
                              <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                                {l.tenant.phone && <p className="flex items-center gap-1.5"><Phone size={11} /> {l.tenant.phone}</p>}
                                {l.tenant.email && <p className="flex items-center gap-1.5"><Mail size={11} /> {l.tenant.email}</p>}
                              </div>
                            </div>
                          )}
                          <div className="space-y-2">
                            <PhotoGallery
                              photos={l.photos || []}
                              onAdd={(file) => addPhoto(l.id, file)}
                              onRemove={(index) => removePhoto(l.id, index)}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap gap-1">
                              {(l.pdfs || []).map((pdf: any, i: number) => (
                                <div key={i} className="flex items-center gap-1 rounded border px-2 py-1 text-xs">
                                  <button onClick={() => downloadPdf(pdf.data, pdf.name)} className="flex items-center gap-1 text-primary hover:underline">
                                    <FileText size={11} /> {pdf.name}
                                  </button>
                                  <button onClick={() => removePdf(l.id, i)} className="text-muted-foreground hover:text-destructive"><X size={11} /></button>
                                </div>
                              ))}
                            </div>
                            <div className="space-y-1.5">
                              {(l.pdfCode && unlockedPdfId !== l.id) ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="password"
                                    placeholder="Code (6 chiffres)"
                                    value={pdfUnlockId === l.id ? unlockCode : ''}
                                    onChange={(e) => { setPdfUnlockId(l.id); setUnlockCode(e.target.value) }}
                                    className="h-7 w-28 rounded border px-2 text-xs outline-none focus:ring-2 focus:ring-primary/50"
                                    maxLength={6}
                                  />
                                  <Button size="xs" variant="outline" onClick={() => unlockPdf(l.id)} disabled={unlockCode.length !== 6}>
                                    <Lock size={12} /> Déverrouiller
                                  </Button>
                                </div>
                              ) : (
                                <>
                                  <div className="flex flex-wrap gap-1">
                                    {(unlockedPdfId === l.id ? unlockedPdfData : l.pdfs || []).map((pdf: any, i: number) => (
                                      <div key={i} className="flex items-center gap-1 rounded border px-2 py-1 text-xs">
                                        <button onClick={() => downloadPdf(pdf.data, pdf.name)} className="flex items-center gap-1 text-primary hover:underline">
                                          <FileText size={11} /> {pdf.name}
                                        </button>
                                        <button onClick={() => removePdf(l.id, i)} className="text-muted-foreground hover:text-destructive"><X size={11} /></button>
                                      </div>
                                    ))}
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="file"
                                      accept=".pdf"
                                      className="hidden"
                                      id={`pdf-upload-${l.id}`}
                                      onChange={(e) => e.target.files?.[0] && addPdf(l.id, e.target.files[0])}
                                    />
                                    <Button size="xs" variant="outline" onClick={() => document.getElementById(`pdf-upload-${l.id}`)?.click()}>
                                      <Upload size={12} /> Ajouter un PDF
                                    </Button>
                                    {!l.pdfCode && (
                                      <button onClick={() => setPdfLockDialog(l.id)} className="rounded p-1 text-muted-foreground hover:text-foreground" title="Protéger par un code">
                                        <Lock size={12} />
                                      </button>
                                    )}
                                  </div>
                                  {pdfLockDialog === l.id && (
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="password"
                                        placeholder="Code (6 chiffres)"
                                        id={`pdf-code-${l.id}`}
                                        className="h-7 w-28 rounded border px-2 text-xs outline-none focus:ring-2 focus:ring-primary/50"
                                        maxLength={6}
                                        onChange={() => {}}
                                      />
                                      <Button size="xs" variant="outline" onClick={() => {
                                        const input = document.getElementById(`pdf-code-${l.id}`) as HTMLInputElement
                                        if (input) setPdfLock(l.id, input.value)
                                      }}>
                                        <Lock size={12} /> Verrouiller
                                      </Button>
                                      <Button size="xs" variant="ghost" onClick={() => setPdfLockDialog(null)}>Annuler</Button>
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      )}
                    </Card>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground italic">Aucune location</p>
                )}
              </div>
            </div>
          </>
        ) : (
          <p className="py-8 text-center text-muted-foreground">Dossier introuvable.</p>
        )}
      </DialogContent>
    </Dialog>
  )
}
