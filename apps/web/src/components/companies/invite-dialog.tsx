'use client';

import { emailSchema } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/components/app/form-field';
import { SelectField } from '@/components/app/select-field';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { applyApiError } from '@/lib/form-errors';

const ROLES = {
  PARTNER: 'Associé : consulte tout, sans rien modifier',
  MANAGER: 'Gestionnaire : gère les box, les locataires et les loyers',
} as const;

/** « Inviter un associé » de la page Sociétés (W21), comme à la dernière étape de la prise en main. */
export function InviteDialog({
  companyId,
  companyName,
}: {
  companyId: string;
  companyName: string;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<keyof typeof ROLES>('PARTNER');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [general, setGeneral] = useState<string | null>(null);
  const invite = useMutation({
    mutationFn: () =>
      api(`/companies/${companyId}/invitations`, { method: 'POST', body: { email, role } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['me', 'companies'] });
      toast.success(`Invitation envoyée à ${email.trim()}.`);
      setOpen(false);
    },
    onError: (error) =>
      setGeneral(
        applyApiError(error, (path, message) => {
          if (path !== 'email') return false;
          setEmailError(message);
          return true;
        }),
      ),
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setEmail('');
          setRole('PARTNER');
          setEmailError(undefined);
          setGeneral(null);
          invite.reset();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="link"
          className="h-auto self-start p-0 text-[13px] font-semibold"
          aria-label={`Inviter un associé à ${companyName}`}
        >
          Inviter un associé
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            setGeneral(null);
            if (!emailSchema.safeParse(email).success) {
              setEmailError('Cette adresse email semble incomplète. Vérifiez-la.');
              return;
            }
            setEmailError(undefined);
            invite.mutate();
          }}
        >
          <DialogHeader>
            <DialogTitle>Inviter à {companyName}</DialogTitle>
            <DialogDescription>
              La personne reçoit un lien par email, valable 7 jours, pour rejoindre la société.
            </DialogDescription>
          </DialogHeader>
          <FormField
            label="Adresse email"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={emailError}
          />
          <SelectField
            label="Rôle"
            value={role}
            onChange={(e) => setRole(e.target.value as keyof typeof ROLES)}
          >
            {Object.entries(ROLES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          {general ? <FormAlert>{general}</FormAlert> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={invite.isPending}>
              {invite.isPending ? 'Envoi…' : 'Envoyer l’invitation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
