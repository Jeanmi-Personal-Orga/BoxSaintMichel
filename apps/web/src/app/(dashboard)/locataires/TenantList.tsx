'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Plus, Phone, Mail } from 'lucide-react'

export default function TenantList({ tenants, token }: { tenants: any[]; token: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '', email: '' })

  async function createTenant(e: React.FormEvent) {
    e.preventDefault()
    await apiFetchAuth('/api/tenants', token, {
      method: 'POST',
      body: JSON.stringify(form),
    })
    setOpen(false)
    setForm({ firstName: '', lastName: '', phone: '', email: '' })
    router.refresh()
  }

  return (
    <div>
      <div className="mb-6 flex gap-2">
        <Button onClick={() => setOpen(true)}><Plus /> Nouveau locataire</Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouveau locataire</DialogTitle>
          </DialogHeader>
          <form onSubmit={createTenant} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Prénom</label>
                <Input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Nom</label>
                <Input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} required />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Téléphone</label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Email</label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <Button type="submit">Créer</Button>
          </form>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tenants?.map((t: any) => (
          <Card key={t.id}>
            <CardHeader>
              <CardTitle className="text-base">{t.firstName} {t.lastName}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm text-muted-foreground">
              {t.phone && <p className="flex items-center gap-2"><Phone size={14} />{t.phone}</p>}
              {t.email && <p className="flex items-center gap-2"><Mail size={14} />{t.email}</p>}
              <p className="text-xs">{t._count?.leases ?? 0} location(s)</p>
            </CardContent>
          </Card>
        ))}
        {(!tenants || tenants.length === 0) && (
          <p className="col-span-full text-muted-foreground">Aucun locataire.</p>
        )}
      </div>
    </div>
  )
}
