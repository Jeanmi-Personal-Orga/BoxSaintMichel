'use client'

import { useState, useEffect, useRef } from 'react'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { User, Phone, Mail, FileText, Eye, EyeOff, Upload, Download, Building2, Euro, Calendar } from 'lucide-react'
import LeaseDetailDialog from './LeaseDetailDialog'

export default function TenantDetailDialog({
  tenantId, open, onOpenChange, token,
}: {
  tenantId: string | null; open: boolean; onOpenChange: (v: boolean) => void; token: string
}) {
  const [tenant, setTenant] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [ribCode, setRibCode] = useState('')
  const [ribVisible, setRibVisible] = useState(false)
  const [ribValue, setRibValue] = useState('')
  const [ribError, setRibError] = useState('')
  const [ribSaving, setRibSaving] = useState(false)
  const [newRib, setNewRib] = useState('')
  const [newRibCode, setNewRibCode] = useState('')
  const [leaseDetailId, setLeaseDetailId] = useState<string | null>(null)
  const [leaseDetailOpen, setLeaseDetailOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open || !tenantId) { setTenant(null); return }
    setLoading(true)
    setRibVisible(false)
    setRibValue('')
    setRibCode('')
    setRibError('')
    setNewRib('')
    setNewRibCode('')
    apiFetchAuth(`/api/tenants/${tenantId}`, token)
      .then(setTenant)
      .finally(() => setLoading(false))
  }, [open, tenantId, token])

  async function verifyRib() {
    setRibError('')
    try {
      const data = await apiFetchAuth(`/api/tenants/${tenantId}/verify-rib`, token, {
        method: 'POST',
        body: JSON.stringify({ code: ribCode }),
      })
      setRibValue(data.rib)
      setRibVisible(true)
      setRibCode('')
    } catch {
      setRibError('Code invalide')
    }
  }

  async function saveRib() {
    if (!newRib || !newRibCode) return
    setRibSaving(true)
    await apiFetchAuth(`/api/tenants/${tenantId}/rib`, token, {
      method: 'POST',
      body: JSON.stringify({ code: newRibCode, rib: newRib }),
    })
    setNewRib('')
    setNewRibCode('')
    setRibSaving(false)
    const updated = await apiFetchAuth(`/api/tenants/${tenantId}`, token)
    setTenant(updated)
  }

  async function uploadPdf(leaseId: string, file: File) {
    const reader = new FileReader()
    reader.onload = async () => {
      const base64 = reader.result as string
      await apiFetchAuth(`/api/leases/${leaseId}/pdf`, token, {
        method: 'PUT',
        body: JSON.stringify({ pdf: base64 }),
      })
      const updated = await apiFetchAuth(`/api/tenants/${tenantId}`, token)
      setTenant(updated)
    }
    reader.readAsDataURL(file)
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
      <DialogContent className="!w-[700px] !max-w-[700px] overflow-y-auto" style={{ maxHeight: '90vh' }}>
        {loading ? (
          <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
        ) : tenant ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg">
                <User className="h-5 w-5 text-primary" />
                {tenant.firstName} {tenant.lastName}
              </DialogTitle>
              <DialogDescription>Informations du locataire</DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-1.5 text-sm">
                {tenant.phone && <p className="flex items-center gap-2 text-muted-foreground"><Phone size={14} /> {tenant.phone}</p>}
                {tenant.email && <p className="flex items-center gap-2 text-muted-foreground"><Mail size={14} /> {tenant.email}</p>}
              </div>

              <div>
                <h3 className="text-sm font-semibold mb-2 flex items-center gap-1.5"><FileText size={14} /> Locations</h3>
                {tenant.leases?.length > 0 ? (
                  <div className="space-y-2">
                    {tenant.leases.map((l: any) => (
                      <div key={l.id} className="rounded-lg border p-3 text-sm space-y-1.5 cursor-pointer hover:bg-muted/30 transition-colors" onClick={() => { setLeaseDetailId(l.id); setLeaseDetailOpen(true) }}>
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{l.folder?.name}</span>
                          <Badge variant={l.endDate ? 'secondary' : 'default'} className="text-[10px]">
                            {l.endDate ? 'Terminé' : 'En cours'}
                          </Badge>
                        </div>
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Building2 size={12} /> {l.folder?.site?.name}{l.folder?.site?.address ? ` — ${l.folder.site.address}` : ''}
                        </p>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1"><Calendar size={11} /> {formatDate(l.startDate)}</span>
                          {l.endDate && <span className="flex items-center gap-1"><Calendar size={11} /> {formatDate(l.endDate)}</span>}
                          <span className="flex items-center gap-1"><Euro size={11} /> {Number(l.rentAmount).toLocaleString('fr-FR')}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            ref={fileRef}
                            type="file"
                            accept=".pdf"
                            className="hidden"
                            onChange={(e) => e.target.files?.[0] && uploadPdf(l.id, e.target.files[0])}
                          />
                          {l.leasePdf ? (
                            <div className="flex items-center gap-1">
                              <Button size="xs" variant="outline" onClick={() => downloadPdf(l.leasePdf, `bail-${l.folder?.name || ''}.pdf`)}>
                                <Download size={12} /> PDF
                              </Button>
                              <Button size="xs" variant="outline" onClick={() => fileRef.current?.click()}>
                                <Upload size={12} /> Remplacer
                              </Button>
                            </div>
                          ) : (
                            <Button size="xs" variant="outline" onClick={() => fileRef.current?.click()}>
                              <Upload size={12} /> Importer un PDF
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground italic">Aucune location</p>
                )}
              </div>

              <div>
                <h3 className="text-sm font-semibold mb-2 flex items-center gap-1.5"><Euro size={14} /> RIB</h3>
                {tenant.ribEncrypted ? (
                  <div className="space-y-2">
                    {ribVisible ? (
                      <div className="rounded-lg border p-3 text-sm font-mono break-all">
                        {ribValue}
                        <button onClick={() => { setRibVisible(false); setRibCode('') }} className="ml-2 text-muted-foreground hover:text-foreground align-middle">
                          <EyeOff size={14} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Input
                          type="password"
                          placeholder="Code secret (6 chiffres)"
                          value={ribCode}
                          onChange={(e) => setRibCode(e.target.value)}
                          className="h-8 w-44 text-xs"
                          minLength={6}
                          maxLength={6}
                          pattern="[0-9]{6}"
                          inputMode="numeric"
                        />
                        <Button size="sm" variant="outline" onClick={verifyRib} className="h-8 text-xs">
                          <Eye size={12} /> Voir
                        </Button>
                        {ribError && <span className="text-xs text-destructive">{ribError}</span>}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">Aucun RIB enregistré</p>
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="IBAN"
                        value={newRib}
                        onChange={(e) => setNewRib(e.target.value)}
                        className="h-8 flex-1 text-xs"
                      />
                      <Input
                        type="password"
                        placeholder="Code (6 chiffres)"
                        value={newRibCode}
                        onChange={(e) => setNewRibCode(e.target.value)}
                        className="h-8 w-32 text-xs"
                        minLength={6}
                        maxLength={6}
                        pattern="[0-9]{6}"
                        inputMode="numeric"
                      />
                      <Button size="sm" variant="outline" onClick={saveRib} disabled={ribSaving || !newRib || !newRibCode} className="h-8 text-xs">
                        Enregistrer
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <p className="py-8 text-center text-muted-foreground">Locataire introuvable.</p>
        )}

        <LeaseDetailDialog
          leaseId={leaseDetailId}
          open={leaseDetailOpen}
          onOpenChange={(v) => { setLeaseDetailOpen(v); if (!v) setLeaseDetailId(null) }}
          token={token}
        />
      </DialogContent>
    </Dialog>
  )
}
