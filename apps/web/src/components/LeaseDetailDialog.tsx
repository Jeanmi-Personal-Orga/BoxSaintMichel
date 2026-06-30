'use client'

import { useState, useEffect, useRef } from 'react'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Card, CardContent } from '@/components/ui/card'
import { Home, User, Euro, Calendar, FileText, Download, Upload, Phone, Mail, Building2, Image, X, ChevronLeft, ChevronRight, Lock } from 'lucide-react'

function PhotoGallery({ photos, onAdd, onRemove }: { photos: string[]; onAdd: (file: File) => void; onRemove: (index: number) => void }) {
  const [lightbox, setLightbox] = useState<number | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {photos.map((photo, i) => (
          <div key={i} className="group relative">
            <img src={photo} alt="" className="h-20 w-20 cursor-pointer rounded-lg object-cover ring-1 ring-foreground/10" onClick={() => setLightbox(i)} />
            <button onClick={() => onRemove(i)} className="absolute -top-1.5 -right-1.5 rounded-full bg-destructive p-0.5 text-destructive-foreground opacity-0 transition-opacity group-hover:opacity-100"><X size={12} /></button>
          </div>
        ))}
        {photos.length < 4 && (
          <button onClick={() => inputRef.current?.click()} className="flex h-20 w-20 items-center justify-center rounded-lg border-2 border-dashed text-muted-foreground hover:bg-muted/50 transition-colors"><Image size={20} /></button>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { onAdd(f); e.target.value = '' } }} />
      {lightbox !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80" onClick={() => setLightbox(null)}>
          <button onClick={(e) => { e.stopPropagation(); setLightbox(Math.max(0, lightbox - 1)) }} className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/20 p-2 text-white hover:bg-white/30" disabled={lightbox === 0}><ChevronLeft size={24} /></button>
          <img src={photos[lightbox]} alt="" className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
          <button onClick={(e) => { e.stopPropagation(); setLightbox(Math.min(photos.length - 1, lightbox + 1)) }} className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/20 p-2 text-white hover:bg-white/30" disabled={lightbox === photos.length - 1}><ChevronRight size={24} /></button>
          <button onClick={() => setLightbox(null)} className="absolute right-4 top-4 rounded-full bg-white/20 p-2 text-white hover:bg-white/30"><X size={20} /></button>
        </div>
      )}
    </>
  )
}

export default function LeaseDetailDialog({
  leaseId, open, onOpenChange, token,
}: {
  leaseId: string | null; open: boolean; onOpenChange: (v: boolean) => void; token: string
}) {
  const [lease, setLease] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [unlockCode, setUnlockCode] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [lockDialog, setLockDialog] = useState(false)

  useEffect(() => {
    if (!open || !leaseId) { setLease(null); setUnlocked(false); return }
    setLoading(true)
    apiFetchAuth(`/api/leases/${leaseId}`, token)
      .then(setLease)
      .finally(() => setLoading(false))
  }, [open, leaseId, token])

  async function unlockPdfs() {
    try {
      const data = await apiFetchAuth(`/api/leases/${leaseId}/verify-pdf-code`, token, {
        method: 'POST',
        body: JSON.stringify({ code: unlockCode }),
      })
      setLease({ ...lease, pdfs: data.pdfs })
      setUnlocked(true)
      setUnlockCode('')
    } catch {
      alert('Code invalide')
    }
  }

  async function setLock(code: string) {
    if (!/^\d{6}$/.test(code)) return
    await apiFetchAuth(`/api/leases/${leaseId}/pdf-code`, token, {
      method: 'POST',
      body: JSON.stringify({ code }),
    })
    setLockDialog(false)
    const updated = await apiFetchAuth(`/api/leases/${leaseId}`, token)
    setLease(updated)
  }

  async function addPdf(file: File) {
    if (!lease) return
    const reader = new FileReader()
    reader.onload = async () => {
      const pdfs = [...(lease.pdfs || []), { name: file.name, data: reader.result }]
      await apiFetchAuth(`/api/leases/${leaseId}/pdfs`, token, {
        method: 'PUT',
        body: JSON.stringify({ pdfs }),
      })
      const updated = await apiFetchAuth(`/api/leases/${leaseId}`, token)
      setLease(updated)
    }
    reader.readAsDataURL(file)
  }

  async function removePdf(index: number) {
    if (!lease) return
    const pdfs = (lease.pdfs || []).filter((_: any, i: number) => i !== index)
    await apiFetchAuth(`/api/leases/${leaseId}/pdfs`, token, {
      method: 'PUT',
      body: JSON.stringify({ pdfs }),
    })
    const updated = await apiFetchAuth(`/api/leases/${leaseId}`, token)
    setLease(updated)
  }

  async function addPhoto(file: File) {
    if ((lease.photos?.length || 0) >= 4) return
    const reader = new FileReader()
    reader.onload = async () => {
      const photos = [...(lease.photos || []), reader.result]
      await apiFetchAuth(`/api/leases/${leaseId}/photos`, token, {
        method: 'PUT',
        body: JSON.stringify({ photos }),
      })
      const updated = await apiFetchAuth(`/api/leases/${leaseId}`, token)
      setLease(updated)
    }
    reader.readAsDataURL(file)
  }

  async function removePhoto(index: number) {
    const photos = (lease.photos || []).filter((_: any, i: number) => i !== index)
    await apiFetchAuth(`/api/leases/${leaseId}/photos`, token, {
      method: 'PUT',
      body: JSON.stringify({ photos }),
    })
    const updated = await apiFetchAuth(`/api/leases/${leaseId}`, token)
    setLease(updated)
  }

  function downloadPdf(base64: string, fileName: string) {
    const a = document.createElement('a')
    a.href = base64
    a.download = fileName
    a.click()
  }

  const formatDate = (d: string) => new Date(d).toLocaleDateString('fr-FR')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!w-[750px] !max-w-[750px] overflow-y-auto" style={{ maxHeight: '90vh' }}>
        {loading ? (
          <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
        ) : lease ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg">
                <FileText className="h-5 w-5 text-primary" />
                Location — {lease.folder?.name}
              </DialogTitle>
              <DialogDescription className="flex items-center gap-2">
                <Badge variant={lease.endDate ? 'secondary' : 'default'} className="text-[10px]">
                  {lease.endDate ? 'Terminé' : 'En cours'}
                </Badge>
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Building2 size={12} /> {lease.folder?.site?.name}
                </span>
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="space-y-1">
                  <p className="text-[10px] font-medium text-muted-foreground">Date d'entrée</p>
                  <p className="flex items-center gap-1"><Calendar size={13} /> {formatDate(lease.startDate)}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-medium text-muted-foreground">Date de fin</p>
                  <p className="flex items-center gap-1">{lease.endDate ? <><Calendar size={13} /> {formatDate(lease.endDate)}</> : <span className="text-muted-foreground italic">-</span>}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-medium text-muted-foreground">Loyer</p>
                  <p className="flex items-center gap-1"><Euro size={13} /> {Number(lease.rentAmount).toLocaleString('fr-FR')} €</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-medium text-muted-foreground">Dépôt de garantie</p>
                  <p className="flex items-center gap-1"><Euro size={13} /> {Number(lease.depositAmount).toLocaleString('fr-FR')} €</p>
                </div>
              </div>

              {lease.tenant && (
                <Card>
                  <CardContent className="p-3 space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">Locataire</p>
                    <p className="text-sm font-medium flex items-center gap-1.5"><User size={14} /> {lease.tenant.firstName} {lease.tenant.lastName}</p>
                    <div className="text-xs text-muted-foreground space-y-0.5">
                      {lease.tenant.phone && <p className="flex items-center gap-1.5"><Phone size={11} /> {lease.tenant.phone}</p>}
                      {lease.tenant.email && <p className="flex items-center gap-1.5"><Mail size={11} /> {lease.tenant.email}</p>}
                    </div>
                  </CardContent>
                </Card>
              )}

              <div>
                <h3 className="text-xs font-semibold mb-2">Photos</h3>
                <PhotoGallery
                  photos={lease.photos || []}
                  onAdd={addPhoto}
                  onRemove={removePhoto}
                />
              </div>

              <div>
                <h3 className="text-xs font-semibold mb-2">Documents PDF</h3>
                <div className="space-y-1.5">
                  {(lease.pdfCode && !unlocked) ? (
                    <div className="flex items-center gap-1">
                      <input type="password" placeholder="Code (6 chiffres)" value={unlockCode} onChange={(e) => setUnlockCode(e.target.value)} className="h-7 w-28 rounded border px-2 text-xs outline-none focus:ring-2 focus:ring-primary/50" maxLength={6} />
                      <Button size="xs" variant="outline" onClick={unlockPdfs} disabled={unlockCode.length !== 6}><Lock size={12} /> Déverrouiller</Button>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1">
                        {(lease.pdfs || []).map((pdf: any, i: number) => (
                          <div key={i} className="flex items-center gap-1 rounded border px-2 py-1 text-xs">
                            <button onClick={() => downloadPdf(pdf.data, pdf.name)} className="flex items-center gap-1 text-primary hover:underline"><FileText size={11} /> {pdf.name}</button>
                            <button onClick={() => removePdf(i)} className="text-muted-foreground hover:text-destructive"><X size={11} /></button>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        <input type="file" accept=".pdf" className="hidden" id="pdf-upload" onChange={(e) => e.target.files?.[0] && addPdf(e.target.files[0])} />
                        <Button size="xs" variant="outline" onClick={() => document.getElementById('pdf-upload')?.click()}><Upload size={12} /> Ajouter un PDF</Button>
                        {!lease.pdfCode && <button onClick={() => setLockDialog(true)} className="rounded p-1 text-muted-foreground hover:text-foreground" title="Protéger par un code"><Lock size={12} /></button>}
                      </div>
                      {lockDialog && (
                        <div className="flex items-center gap-1">
                          <input type="password" placeholder="Code (6 chiffres)" id="pdf-lock-code" className="h-7 w-28 rounded border px-2 text-xs outline-none focus:ring-2 focus:ring-primary/50" maxLength={6} />
                          <Button size="xs" variant="outline" onClick={() => { const inp = document.getElementById('pdf-lock-code') as HTMLInputElement; if (inp) setLock(inp.value) }}><Lock size={12} /> Verrouiller</Button>
                          <Button size="xs" variant="ghost" onClick={() => setLockDialog(false)}>Annuler</Button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : (
          <p className="py-8 text-center text-muted-foreground">Location introuvable.</p>
        )}
      </DialogContent>
    </Dialog>
  )
}
