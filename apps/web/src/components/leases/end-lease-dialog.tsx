'use client';

import type { Lease } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/components/app/form-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { dayInput, formatDate, parisToday } from '@/lib/format';
import { fullName } from '@/lib/labels';

/**
 * Fin d'un bail actif. Date passée ou du jour : le bail se termine tout de suite et le box
 * redevient libre. Date à venir : le bail reste en cours, la tâche de 3 h le termine ce jour-là.
 */
export function EndLeaseDialog({
  companyId,
  lease,
  open,
  onOpenChange,
}: {
  companyId: string;
  lease: Lease;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const queryClient = useQueryClient();
  const [date, setDate] = useState(() => parisToday());
  const [error, setError] = useState<string | null>(null);
  const future = date > parisToday();

  const close = (next: boolean) => {
    if (!next) {
      setDate(parisToday());
      setError(null);
    }
    onOpenChange(next);
  };
  const end = useMutation({
    mutationFn: () =>
      api<Lease>(`/companies/${companyId}/leases/${lease.id}/end`, {
        method: 'POST',
        body: { endDate: date },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['companies', companyId] });
      toast.success(
        future
          ? `Fin du bail fixée au ${formatDate(date)}.`
          : `Bail de ${fullName(lease.tenant)} terminé. Le box ${lease.unit.reference} est libre.`,
      );
      close(false);
    },
    onError: (e) => setError(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-[28px] leading-9 font-normal">
            Terminer le bail
          </DialogTitle>
          <DialogDescription>
            Bail de {fullName(lease.tenant)} sur le box {lease.unit.reference}, commencé le{' '}
            {formatDate(lease.startDate)}.
          </DialogDescription>
        </DialogHeader>
        <form
          id={`${id}-form`}
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            if (!date) return setError('Indiquez la date de fin du bail.');
            if (date < dayInput(lease.startDate)) {
              return setError('La date de fin doit suivre la date de début du bail.');
            }
            end.mutate();
          }}
        >
          <FormField
            label="Date de fin"
            type="date"
            value={date}
            min={dayInput(lease.startDate)}
            onChange={(e) => setDate(e.target.value)}
          />
          <p className="text-muted-foreground">
            {future
              ? `Le bail reste en cours jusqu’au ${formatDate(date)}, puis le box redevient libre.`
              : 'Le bail se termine maintenant et le box redevient libre. Les échéances déjà créées restent à suivre dans les paiements.'}
          </p>
          {error ? (
            <p
              role="alert"
              className="rounded-md border border-status-impaye/40 bg-status-impaye/10 px-4 py-3"
            >
              {error}
            </p>
          ) : null}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            Annuler
          </Button>
          <Button type="submit" form={`${id}-form`} variant="destructive" disabled={end.isPending}>
            {end.isPending
              ? 'Enregistrement…'
              : future
                ? 'Fixer la date de fin'
                : 'Terminer le bail'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
