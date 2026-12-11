'use client';

import {
  DOCUMENT_TYPE_LABELS,
  type DocumentRequirement,
  OPTIONAL_REQUIREMENT_TYPES,
} from '@loumybox/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/api';
import { applyApiError } from '@/lib/form-errors';

type Choice = 'NONE' | 'BEFORE_DECISION' | 'BEFORE_ENTRY';

const HINTS: Record<(typeof OPTIONAL_REQUIREMENT_TYPES)[number], string> = {
  PROOF_OF_ADDRESS: 'Facture ou avis d’imposition de moins de 3 mois.',
  INSURANCE_CERTIFICATE: 'Assurance des biens stockés.',
  KBIS: 'Pour les professionnels.',
};

/**
 * Pièces demandées aux candidats d'un site. La pièce d'identité l'est toujours ; les autres
 * sont exigées avant la décision, ou seulement attendues avant l'entrée.
 */
export function DocumentRequirements({
  companyId,
  siteId,
  editable,
}: {
  companyId: string;
  siteId: string;
  editable: boolean;
}) {
  const queryClient = useQueryClient();
  const key = ['companies', companyId, 'sites', siteId, 'document-requirements'];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      api<{ items: DocumentRequirement[] }>(
        `/companies/${companyId}/sites/${siteId}/document-requirements`,
        { signal },
      ),
    select: (data) => data.items,
  });
  const [saving, setSaving] = useState(false);
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return <LoadingBlock lines={2} />;
  const items = query.data;
  const choiceOf = (type: string): Choice => {
    const item = items.find((i) => i.type === type);
    return !item ? 'NONE' : item.isRequired ? 'BEFORE_DECISION' : 'BEFORE_ENTRY';
  };

  async function save(type: string, choice: Choice) {
    const next = OPTIONAL_REQUIREMENT_TYPES.flatMap((t) => {
      const c = t === type ? choice : choiceOf(t);
      return c === 'NONE' ? [] : [{ type: t, isRequired: c === 'BEFORE_DECISION' }];
    });
    setSaving(true);
    try {
      const data = await api<{ items: DocumentRequirement[] }>(
        `/companies/${companyId}/sites/${siteId}/document-requirements`,
        { method: 'PUT', body: { items: next } },
      );
      queryClient.setQueryData(key, data);
      toast.success('Pièces demandées enregistrées.');
    } catch (error) {
      toast.error(applyApiError(error, () => false) ?? 'Un problème est survenu.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ul className="flex flex-col divide-y rounded-card border bg-card">
      <li className="flex items-center gap-3 px-4 py-3">
        <span className="min-w-0 flex-1">
          {DOCUMENT_TYPE_LABELS.ID_DOCUMENT}
          <span className="block text-[13px] text-muted-foreground">
            Toujours demandée, avant votre décision.
          </span>
        </span>
        <Switch checked disabled aria-label="Pièce d’identité : toujours demandée" />
      </li>
      {OPTIONAL_REQUIREMENT_TYPES.map((type) => {
        const choice = choiceOf(type);
        const label = DOCUMENT_TYPE_LABELS[type];
        return (
          <li key={type} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
            <span className="min-w-0 flex-1">
              {label}
              <span className="block text-[13px] text-muted-foreground">{HINTS[type]}</span>
            </span>
            <div className="flex items-center gap-3">
              {choice !== 'NONE' ? (
                <select
                  aria-label={`${label} : quand`}
                  className="h-9 rounded-md border bg-background px-2 text-[13px]"
                  value={choice}
                  disabled={!editable || saving}
                  onChange={(e) => void save(type, e.target.value as Choice)}
                >
                  <option value="BEFORE_DECISION">Avant la décision</option>
                  <option value="BEFORE_ENTRY">Avant l’entrée</option>
                </select>
              ) : null}
              <Switch
                checked={choice !== 'NONE'}
                disabled={!editable || saving}
                aria-label={`Demander : ${label}`}
                onCheckedChange={(on) => void save(type, on ? 'BEFORE_DECISION' : 'NONE')}
              />
            </div>
          </li>
        );
      })}
      <li className="flex items-center gap-3 px-4 py-3">
        <span className="min-w-0 flex-1 text-muted-foreground">
          {DOCUMENT_TYPE_LABELS.BANK_DETAILS}
          <span className="block text-[13px]">
            Indisponible pendant la bêta : aucune donnée bancaire n’est collectée. Il pourra être
            demandé avec le prélèvement.
          </span>
        </span>
        <Switch checked={false} disabled aria-label="RIB : indisponible pendant la bêta" />
      </li>
    </ul>
  );
}
