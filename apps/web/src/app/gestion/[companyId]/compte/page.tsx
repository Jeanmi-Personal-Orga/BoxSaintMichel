'use client';

import { ROLE_LABELS } from '@loumybox/shared';
import type { ReactNode } from 'react';
import { AppearanceCard } from '@/components/account/appearance-card';
import {
  EmailDialog,
  NameDialog,
  PasswordDialog,
  PendingEmail,
  PhoneDialog,
} from '@/components/account/edit-dialogs';
import { PageHeader } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCompany, useSignOut } from '@/lib/session';

/** « Paramètres » (maquette « Web / Navigation / 04 ») : compte, apparence, sociétés, déconnexion. */
export default function AccountPage() {
  const { me } = useCompany();
  const signOut = useSignOut();
  return (
    <>
      <PageHeader title="Paramètres" description="Votre compte et l’affichage de Loumybox." />
      {/* Cartes aux deux tiers de la largeur, comme la maquette. */}
      <div className="flex max-w-[760px] flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-[17px] font-semibold">Mon compte</CardTitle>
            <CardDescription>
              Ces informations apparaissent sur les quittances et les emails envoyés aux locataires.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y border-t">
              <Row
                label="Nom"
                action={<NameDialog firstName={me.firstName} lastName={me.lastName} />}
              >
                {me.firstName} {me.lastName}
              </Row>
              <Row label="Email" action={<EmailDialog email={me.email} />}>
                {me.email}
                {me.pendingEmail ? <PendingEmail pendingEmail={me.pendingEmail} /> : null}
              </Row>
              <Row label="Téléphone" action={<PhoneDialog phone={me.phone} />}>
                {me.phone ?? <span className="text-muted-foreground">Non renseigné</span>}
              </Row>
              <Row label="Mot de passe" action={<PasswordDialog />}>
                <span aria-label="masqué">••••••••</span>
              </Row>
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <AppearanceCard />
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
        <Card>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <h2 className="text-[17px] font-semibold">Se déconnecter</h2>
              <p className="text-[13px] text-muted-foreground">
                Vous devrez saisir à nouveau votre email et votre mot de passe.
              </p>
            </div>
            <Button variant="outline" onClick={() => void signOut()}>
              Se déconnecter
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Row({
  label,
  action,
  children,
}: {
  label: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-4 sm:grid-cols-[160px_1fr_auto]">
      <dt className="text-[13px] font-medium text-muted-foreground sm:col-start-1">{label}</dt>
      <dd className="col-start-1 row-start-2 break-words sm:col-start-2 sm:row-start-1">
        {children}
      </dd>
      <dd className="col-start-2 row-span-2 row-start-1 sm:col-start-3 sm:row-span-1">{action}</dd>
    </div>
  );
}
