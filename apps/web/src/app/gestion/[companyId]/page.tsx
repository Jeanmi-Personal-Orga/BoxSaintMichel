'use client';

import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import {
  CalendarCard,
  Indicators,
  NextDaysCard,
  RentsCard,
  TodoCard,
} from '@/components/dashboard/dashboard-blocks';
import { Button } from '@/components/ui/button';
import { fileUrl } from '@/lib/api';
import { headline } from '@/lib/dashboard';
import { parisMonth } from '@/lib/format';
import { useDashboard } from '@/lib/queries';
import { canEdit, useAllCompanies, useCompany } from '@/lib/session';

/**
 * Tableau de bord de la société (maquette « Web / D / 01 ») ; avec « Toutes les sociétés »
 * (W21), celui de toutes, et la carte des loyers propose un onglet par société.
 */
export default function DashboardPage() {
  const { me, company } = useCompany();
  const all = useAllCompanies();
  const [month, setMonth] = useState(parisMonth);
  const query = useDashboard(all ? null : company.id, month);
  const data = query.data;
  const base = `/gestion/${company.id}`;

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        heading={
          <>
            Bonjour <span className="font-semibold">{me.firstName}</span>
          </>
        }
        description={data ? headline(data) : undefined}
        action={
          data && !all ? (
            <>
              <Button variant="outline" asChild>
                <a
                  href={fileUrl(`/companies/${company.id}/payments/export?month=${data.rentMonth}`)}
                  download
                >
                  Exporter
                </a>
              </Button>
              {canEdit(company) ? (
                <Button asChild>
                  <Link href={`${base}/sites`}>Ajouter un box</Link>
                </Button>
              ) : null}
            </>
          ) : undefined
        }
      />
      {!all && company.role === 'OWNER' && !company.onboardedAt ? (
        <div className="flex flex-col gap-3 rounded-card border bg-sand-soft p-5 sm:flex-row sm:items-center sm:justify-between">
          <p>La prise en main de {company.name} n’est pas terminée.</p>
          <Button asChild>
            <Link href={`/gestion/prise-en-main?societe=${company.id}`}>
              Reprendre la prise en main
            </Link>
          </Button>
        </div>
      ) : null}
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : !data ? (
        <LoadingBlock lines={6} />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-6">
            <Indicators data={data} base={base} />
            <RentsCard data={data} base={base} />
            <TodoCard data={data} />
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <CalendarCard data={data} month={month} onMonth={setMonth} />
            <NextDaysCard data={data} base={base} />
          </div>
        </div>
      )}
    </>
  );
}
