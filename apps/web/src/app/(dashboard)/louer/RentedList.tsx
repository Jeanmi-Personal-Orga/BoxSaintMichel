'use client'

import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'

export default function RentedList({ leases }: { leases: any[] }) {
  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Box / Appartement</TableHead>
            <TableHead>Site</TableHead>
            <TableHead>Locataire</TableHead>
            <TableHead>Date d'entrée</TableHead>
            <TableHead>Date de fin</TableHead>
            <TableHead>Loyer</TableHead>
            <TableHead>Dépôt</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leases?.map((lease: any) => (
            <TableRow key={lease.id}>
              <TableCell className="font-medium">{lease.folder?.name}</TableCell>
              <TableCell className="text-muted-foreground">{lease.folder?.site?.name}</TableCell>
              <TableCell>{lease.tenant?.firstName} {lease.tenant?.lastName}</TableCell>
              <TableCell>{new Date(lease.startDate).toLocaleDateString('fr-FR')}</TableCell>
              <TableCell>{lease.endDate ? new Date(lease.endDate).toLocaleDateString('fr-FR') : '-'}</TableCell>
              <TableCell>{Number(lease.rentAmount).toLocaleString('fr-FR')} €</TableCell>
              <TableCell>{Number(lease.depositAmount).toLocaleString('fr-FR')} €</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {(!leases || leases.length === 0) && (
        <p className="p-4 text-center text-muted-foreground">Aucune location en cours.</p>
      )}
    </div>
  )
}
