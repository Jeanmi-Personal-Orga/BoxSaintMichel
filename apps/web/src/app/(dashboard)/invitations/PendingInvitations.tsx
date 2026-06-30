'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Mail, Building2, Check, X, Loader2 } from 'lucide-react'

export default function PendingInvitations({
  invitations: initial, token,
}: {
  invitations: any[]; token: string
}) {
  const router = useRouter()
  const [invitations, setInvitations] = useState(initial)
  const [loadingId, setLoadingId] = useState<string | null>(null)

  async function handleAccept(invitation: any) {
    setLoadingId(invitation.id)
    try {
      await apiFetchAuth(`/api/invitations/${invitation.token}/accept`, token, {
        method: 'POST',
      })
      setInvitations((prev) => prev.filter((i) => i.id !== invitation.id))
    } catch (err: any) {
      alert(err.message)
    }
    setLoadingId(null)
  }

  if (invitations.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          <Mail size={32} className="mx-auto mb-2 opacity-40" />
          <p>Aucune invitation en attente.</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      {invitations.map((inv: any) => (
        <Card key={inv.id}>
          <CardContent className="flex items-center justify-between p-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="rounded-lg bg-primary/10 p-2">
                <Building2 size={20} className="text-primary" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold truncate">{inv.site.name}</p>
                {inv.site.address && <p className="text-xs text-muted-foreground truncate">{inv.site.address}</p>}
                <p className="text-xs text-muted-foreground">
                  Invité par {inv.invitedBy?.name || inv.invitedBy?.email}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 ml-3">
              <Badge variant="outline" className="text-[10px]">En attente</Badge>
              <Button
                size="sm"
                onClick={() => handleAccept(inv)}
                disabled={loadingId === inv.id}
              >
                {loadingId === inv.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                Accepter
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
