'use client';

import type { TenantDetail } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { keys } from '@/lib/queries';

/**
 * Accès du locataire à son espace (W11) : ouvert, invitation en cours, ou bouton pour l'inviter.
 * L'invitation part à l'adresse de la fiche et vaut 7 jours.
 */
export function PortalInvite({
  companyId,
  tenant,
  editable,
}: {
  companyId: string;
  tenant: TenantDetail;
  editable: boolean;
}) {
  const queryClient = useQueryClient();
  const invite = useMutation({
    mutationFn: () =>
      api(`/companies/${companyId}/tenants/${tenant.id}/invite`, { method: 'POST' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.tenant(companyId, tenant.id) });
      toast.success(`Invitation envoyée à ${tenant.email}.`);
    },
    onError: (error) => toast.error(error.message),
  });
  if (tenant.portal === 'LINKED') return <>Ouvert : le locataire suit son bail et ses loyers</>;
  const hasLease = tenant.leases.some((l) => l.status !== 'ENDED');
  return (
    <span className="flex flex-col items-start gap-2">
      <span className="text-muted-foreground">
        {tenant.portal === 'INVITED' && tenant.portalInvitedAt
          ? `Invitation envoyée le ${formatDate(tenant.portalInvitedAt)}`
          : 'Pas encore invité'}
      </span>
      {editable && hasLease ? (
        <Button
          size="sm"
          variant="outline"
          disabled={invite.isPending}
          onClick={() => invite.mutate()}
        >
          {invite.isPending
            ? 'Envoi…'
            : tenant.portal === 'INVITED'
              ? 'Renvoyer l’invitation'
              : 'Inviter à son espace'}
        </Button>
      ) : null}
    </span>
  );
}
