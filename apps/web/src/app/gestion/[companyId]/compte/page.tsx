'use client';

import { ROLE_LABELS } from '@loumybox/shared';
import { PageHeader } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useCompany, useSignOut } from '@/lib/session';

export default function AccountPage() {
  const { me } = useCompany();
  const signOut = useSignOut();
  const rows = [
    ['Nom', `${me.firstName} ${me.lastName}`],
    ['Adresse email', me.email],
    ['Téléphone', me.phone ?? 'Non renseigné'],
  ];
  return (
    <>
      <PageHeader title="Mon compte" />
      <Card>
        <CardHeader>
          <CardTitle className="text-[17px] font-semibold">Profil</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-[200px_1fr]">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-[17px] font-semibold">Sociétés</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {me.companies.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
              >
                <span>{c.name}</span>
                <span className="text-[13px] text-muted-foreground">{ROLE_LABELS[c.role]}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <div>
        <Button variant="outline" onClick={() => void signOut()}>
          Se déconnecter
        </Button>
      </div>
    </>
  );
}
