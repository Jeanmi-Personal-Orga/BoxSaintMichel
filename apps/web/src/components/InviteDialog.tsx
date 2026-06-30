'use client'

import { useState, useEffect } from 'react'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Mail, X, UserPlus, Link2, Loader2 } from 'lucide-react'

export default function InviteDialog({
  siteId, open, onOpenChange, token,
}: {
  siteId: string; open: boolean; onOpenChange: (v: boolean) => void; token: string
}) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('viewer')
  const [invitations, setInvitations] = useState<any[]>([])
  const [members, setMembers] = useState<{ owner: any; members: any[] } | null>(null)
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (!open) return
    loadData()
  }, [open, siteId, token])

  async function loadData() {
    setLoading(true)
    setError('')
    setSuccess('')
    try {
      const [invData, membersData] = await Promise.all([
        apiFetchAuth(`/api/sites/${siteId}/invitations`, token),
        apiFetchAuth(`/api/sites/${siteId}/members`, token),
      ])
      setInvitations(invData || [])
      setMembers(membersData || null)
    } catch (err: any) {
      setError(err.message)
    }
    setLoading(false)
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    if (!email) return
    setSending(true)
    setError('')
    setSuccess('')
    try {
      await apiFetchAuth(`/api/sites/${siteId}/invitations`, token, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), role }),
      })
      setSuccess(`Invitation envoyée à ${email}`)
      setEmail('')
      loadData()
    } catch (err: any) {
      setError(err.message)
    }
    setSending(false)
  }

  async function handleCancel(invitationId: string) {
    try {
      await apiFetchAuth(`/api/sites/${siteId}/invitations/${invitationId}`, token, {
        method: 'DELETE',
      })
      setInvitations((prev) => prev.filter((i) => i.id !== invitationId))
    } catch (err: any) {
      setError(err.message)
    }
  }

  async function handleRemoveMember(userId: string) {
    try {
      await apiFetchAuth(`/api/sites/${siteId}/members/${userId}`, token, {
        method: 'DELETE',
      })
      loadData()
    } catch (err: any) {
      setError(err.message)
    }
  }

  const roleLabel = (r: string) => {
    switch (r) {
      case 'admin': return 'Administrateur'
      case 'manager': return 'Gestionnaire'
      case 'viewer': return 'Observateur'
      default: return r
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Partager le site</DialogTitle>
          <DialogDescription>Invitez des collaborateurs à accéder à ce site.</DialogDescription>
        </DialogHeader>

        {error && <p className="rounded bg-destructive/10 p-2 text-xs text-destructive">{error}</p>}
        {success && <p className="rounded bg-green-100 p-2 text-xs text-green-700">{success}</p>}

        <form onSubmit={handleInvite} className="space-y-3">
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1">
              <label className="text-xs font-medium">Adresse email</label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@exemple.fr"
                required
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Rôle</label>
              <Select value={role} onValueChange={(v) => v && setRole(v)}>
                <SelectTrigger className="h-9 w-[140px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="manager">Gestionnaire</SelectItem>
                  <SelectItem value="viewer">Observateur</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" size="sm" disabled={sending || !email} className="h-9">
              {sending ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
              Inviter
            </Button>
          </div>
        </form>

        {loading ? (
          <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
        ) : (
          <div className="space-y-4 max-h-80 overflow-y-auto">
            {/* Membres actuels */}
            {members && (
              <div>
                <h4 className="mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Membres</h4>
                <div className="space-y-1.5">
                  {members.owner && (
                    <div className="flex items-center justify-between rounded border px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Mail size={14} className="shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{members.owner.name || members.owner.email}</p>
                          <p className="truncate text-[11px] text-muted-foreground">{members.owner.email}</p>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[10px] shrink-0 ml-2">{roleLabel(members.owner.membershipRole)}</Badge>
                    </div>
                  )}
                  {members.members?.map((m: any) => (
                    <div key={m.id} className="flex items-center justify-between rounded border px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Mail size={14} className="shrink-0 text-muted-foreground" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{m.name || m.email}</p>
                          <p className="truncate text-[11px] text-muted-foreground">{m.email}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 ml-2">
                        <Badge variant="secondary" className="text-[10px]">{roleLabel(m.membershipRole)}</Badge>
                        <button
                          onClick={() => handleRemoveMember(m.id)}
                          className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Invitations en cours */}
            {invitations.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Invitations en cours</h4>
                <div className="space-y-1.5">
                  {invitations.map((inv: any) => (
                    <div key={inv.id} className="flex items-center justify-between rounded border px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Link2 size={14} className="shrink-0 text-amber-500" />
                        <div className="min-w-0">
                          <p className="truncate text-sm">{inv.email}</p>
                          <p className="text-[11px] text-muted-foreground">{roleLabel(inv.role)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 ml-2">
                        <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-300">En attente</Badge>
                        <button
                          onClick={() => handleCancel(inv.id)}
                          className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(!members || (!members.owner && !members.members?.length)) && invitations.length === 0 && (
              <p className="py-4 text-center text-xs text-muted-foreground">Aucun membre ou invitation en cours.</p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
