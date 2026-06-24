'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetchAuth } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Plus, Shield, Pencil, Trash2 } from 'lucide-react'

const roleLabels: Record<string, string> = { admin: 'Admin', manager: 'Gestionnaire', viewer: 'Consultation' }
const roleVariants: Record<string, 'default' | 'secondary' | 'outline'> = {
  admin: 'default', manager: 'secondary', viewer: 'outline',
}

export default function UserList({ users, token }: { users: any[]; token: string }) {
  const router = useRouter()
  const [createOpen, setCreateOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState({ email: '', password: '', name: '', role: 'manager' })

  function resetForm() {
    setForm({ email: '', password: '', name: '', role: 'manager' })
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault()
    await apiFetchAuth('/api/users', token, {
      method: 'POST',
      body: JSON.stringify(form),
    })
    setCreateOpen(false)
    resetForm()
    router.refresh()
  }

  function openEdit(u: any) {
    setEditId(u.id)
    setForm({ email: u.email, password: '', name: u.name || '', role: u.role })
    setEditOpen(true)
  }

  async function updateUser(e: React.FormEvent) {
    e.preventDefault()
    if (!editId) return
    const body: any = { email: form.email, name: form.name, role: form.role }
    if (form.password) body.password = form.password
    await apiFetchAuth(`/api/users/${editId}`, token, {
      method: 'PUT',
      body: JSON.stringify(body),
    })
    setEditOpen(false)
    setEditId(null)
    resetForm()
    router.refresh()
  }

  async function deleteUser(id: string) {
    if (!confirm('Supprimer cet utilisateur ?')) return
    await apiFetchAuth(`/api/users/${id}`, token, { method: 'DELETE' })
    router.refresh()
  }

  return (
    <div>
      <Button onClick={() => { resetForm(); setCreateOpen(true); }} className="mb-6">
        <Plus /> Nouvel utilisateur
      </Button>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nouvel utilisateur</DialogTitle></DialogHeader>
          <form onSubmit={createUser} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Email</label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Mot de passe</label>
              <Input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Nom</label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Rôle</label>
              <Select value={form.role} onValueChange={(v) => v && setForm({ ...form, role: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="manager">Gestionnaire</SelectItem>
                  <SelectItem value="viewer">Consultation</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit">Créer</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Modifier l'utilisateur</DialogTitle></DialogHeader>
          <form onSubmit={updateUser} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Email</label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Nouveau mot de passe <span className="text-muted-foreground">(laisser vide pour ne pas changer)</span></label>
              <Input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="●●●●●●●●" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Nom</label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Rôle</label>
              <Select value={form.role} onValueChange={(v) => v && setForm({ ...form, role: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="manager">Gestionnaire</SelectItem>
                  <SelectItem value="viewer">Consultation</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit">Enregistrer</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Nom</TableHead>
              <TableHead>Rôle</TableHead>
              <TableHead>Créé le</TableHead>
              <TableHead className="w-24"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users?.map((u: any) => (
              <TableRow key={u.id}>
                <TableCell className="font-medium">{u.email}</TableCell>
                <TableCell>{u.name}</TableCell>
                <TableCell>
                  <Badge variant={roleVariants[u.role] || 'secondary'}>
                    <Shield size={12} className="mr-1" />
                    {roleLabels[u.role] || u.role}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {new Date(u.createdAt).toLocaleDateString('fr-FR')}
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(u)}>
                      <Pencil size={16} />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => deleteUser(u.id)}>
                      <Trash2 size={16} />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {(!users || users.length === 0) && (
          <p className="p-4 text-center text-muted-foreground">Aucun utilisateur.</p>
        )}
      </Card>
    </div>
  )
}
