'use client';

import type { PasswordChangeInput, ProfileInput } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/components/app/form-field';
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
import { applyApiError, useResetOnOpen } from '@/lib/form-errors';
import { ME_KEY } from '@/lib/session';

type Errors = Record<string, string | undefined>;

/** Lien « Modifier » d'une ligne de la carte « Mon compte », qui ouvre son formulaire. */
function EditDialog({
  label,
  title,
  description,
  submitLabel = 'Enregistrer',
  pending,
  error,
  onOpen,
  onSubmit,
  open,
  onOpenChange,
  children,
}: {
  label: string;
  title: string;
  description?: string;
  submitLabel?: string;
  pending: boolean;
  error: string | null;
  onOpen: () => void;
  onSubmit: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  useResetOnOpen(open, title, onOpen);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="link" className="h-auto p-0 font-semibold" aria-label={title}>
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          className="flex flex-col gap-5"
          noValidate
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          {children}
          {error ? <FormAlert>{error}</FormAlert> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Enregistrement…' : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Enregistre une partie du profil (`PATCH /me`) et place les erreurs sous leurs champs. */
function useProfileSave(onDone: () => void, success: string) {
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<Errors>({});
  const [general, setGeneral] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (input: ProfileInput) => api('/me', { method: 'PATCH', body: input }),
    onMutate: () => {
      setErrors({});
      setGeneral(null);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      toast.success(success);
      onDone();
    },
    onError: (error) => {
      const placed: Errors = {};
      setGeneral(
        applyApiError(error, (path, message) => {
          placed[path] = message;
          return true;
        }),
      );
      setErrors(placed);
    },
  });
  const reset = () => {
    setErrors({});
    setGeneral(null);
    save.reset();
  };
  return { save, errors, general, reset };
}

export function NameDialog({ firstName, lastName }: { firstName: string; lastName: string }) {
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState(firstName);
  const [last, setLast] = useState(lastName);
  const { save, errors, general, reset } = useProfileSave(() => setOpen(false), 'Nom enregistré.');
  return (
    <EditDialog
      label="Modifier"
      title="Modifier le nom"
      description="Il apparaît sur les quittances et les emails envoyés aux locataires."
      open={open}
      onOpenChange={setOpen}
      onOpen={() => {
        setFirst(firstName);
        setLast(lastName);
        reset();
      }}
      pending={save.isPending}
      error={general}
      onSubmit={() => save.mutate({ firstName: first, lastName: last })}
    >
      <FormField
        label="Prénom"
        autoComplete="given-name"
        value={first}
        onChange={(e) => setFirst(e.target.value)}
        error={errors.firstName}
      />
      <FormField
        label="Nom"
        autoComplete="family-name"
        value={last}
        onChange={(e) => setLast(e.target.value)}
        error={errors.lastName}
      />
    </EditDialog>
  );
}

export function PhoneDialog({ phone }: { phone: string | null }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(phone ?? '');
  const { save, errors, general, reset } = useProfileSave(
    () => setOpen(false),
    'Téléphone enregistré.',
  );
  return (
    <EditDialog
      label="Modifier"
      title="Modifier le téléphone"
      description="Laissez vide pour le retirer."
      open={open}
      onOpenChange={setOpen}
      onOpen={() => {
        setValue(phone ?? '');
        reset();
      }}
      pending={save.isPending}
      error={general}
      onSubmit={() => save.mutate({ phone: value.trim() || null })}
    >
      <FormField
        label="Téléphone"
        type="tel"
        autoComplete="tel"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        error={errors.phone}
      />
    </EditDialog>
  );
}

export function PasswordDialog() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState<PasswordChangeInput>({ currentPassword: '', newPassword: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [general, setGeneral] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: () => api('/me/password', { method: 'POST', body: input }),
    onMutate: () => {
      setErrors({});
      setGeneral(null);
    },
    onSuccess: () => {
      toast.success('Mot de passe changé. Vos autres appareils devront se reconnecter.');
      setOpen(false);
    },
    onError: (error) => {
      const placed: Errors = {};
      setGeneral(
        applyApiError(error, (path, message) => {
          placed[path] = message;
          return true;
        }),
      );
      setErrors(placed);
    },
  });
  return (
    <EditDialog
      label="Changer"
      title="Changer le mot de passe"
      description="Vos autres appareils devront se reconnecter avec le nouveau mot de passe."
      submitLabel="Changer le mot de passe"
      open={open}
      onOpenChange={setOpen}
      onOpen={() => {
        setInput({ currentPassword: '', newPassword: '' });
        setErrors({});
        setGeneral(null);
        change.reset();
      }}
      pending={change.isPending}
      error={general}
      onSubmit={() => change.mutate()}
    >
      <FormField
        label="Mot de passe actuel"
        type="password"
        autoComplete="current-password"
        value={input.currentPassword}
        onChange={(e) => setInput({ ...input, currentPassword: e.target.value })}
        error={errors.currentPassword}
      />
      <FormField
        label="Nouveau mot de passe"
        type="password"
        autoComplete="new-password"
        hint="8 caractères au moins, dont un chiffre."
        value={input.newPassword}
        onChange={(e) => setInput({ ...input, newPassword: e.target.value })}
        error={errors.newPassword}
      />
    </EditDialog>
  );
}
