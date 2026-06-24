'use client'

export default function RentedList({ leases }: { leases: any[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-white">
      <table className="w-full text-left text-sm">
        <thead className="border-b bg-gray-50">
          <tr>
            <th className="px-4 py-3 font-medium">Box / Appartement</th>
            <th className="px-4 py-3 font-medium">Site</th>
            <th className="px-4 py-3 font-medium">Locataire</th>
            <th className="px-4 py-3 font-medium">Date d'entrée</th>
            <th className="px-4 py-3 font-medium">Date de fin</th>
            <th className="px-4 py-3 font-medium">Loyer</th>
            <th className="px-4 py-3 font-medium">Dépôt</th>
          </tr>
        </thead>
        <tbody>
          {leases?.map((lease: any) => (
            <tr key={lease.id} className="border-b hover:bg-gray-50">
              <td className="px-4 py-3 font-medium">{lease.folder?.name}</td>
              <td className="px-4 py-3 text-gray-600">{lease.folder?.site?.name}</td>
              <td className="px-4 py-3">{lease.tenant?.firstName} {lease.tenant?.lastName}</td>
              <td className="px-4 py-3">{new Date(lease.startDate).toLocaleDateString('fr-FR')}</td>
              <td className="px-4 py-3">
                {lease.endDate ? new Date(lease.endDate).toLocaleDateString('fr-FR') : '-'}
              </td>
              <td className="px-4 py-3">{Number(lease.rentAmount).toLocaleString('fr-FR')} €</td>
              <td className="px-4 py-3">{Number(lease.depositAmount).toLocaleString('fr-FR')} €</td>
            </tr>
          ))}
          {(!leases || leases.length === 0) && (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                Aucune location en cours.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
