'use client';

import { useState } from 'react';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ApiError, SERVER_MESSAGE } from '@/lib/api';
import { parisIso } from '@/lib/visits';

/** Fenêtre avec un message facultatif : annuler une visite. */
export function CancelVisitDialog({
  open,
  onOpenChange,
  who,
  onCancel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Qui reçoit le message : « Le visiteur », « Le propriétaire ». */
  who: string;
  onCancel: (message: string | null) => Promise<void>;
}) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function submit() {
    setPending(true);
    setError(null);
    try {
      await onCancel(message.trim() || null);
      setMessage('');
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : SERVER_MESSAGE);
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Annuler la visite ?</DialogTitle>
          <DialogDescription>
            {who} est prévenu par email et le créneau redevient libre.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor="cancel-message" className="text-[13px] font-medium">
            Message (facultatif)
          </Label>
          <Textarea
            id="cancel-message"
            value={message}
            maxLength={500}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>
        {error ? <FormAlert>{error}</FormAlert> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Garder la visite
          </Button>
          <Button variant="destructive" disabled={pending} onClick={() => void submit()}>
            {pending ? 'Annulation…' : 'Annuler la visite'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Proposer un autre créneau : jour et heure de Paris, message facultatif. */
export function ProposeSlotDialog({
  open,
  onOpenChange,
  onPropose,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPropose: (startsAt: string, message: string | null) => Promise<void>;
}) {
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function submit() {
    setError(null);
    if (!day || !time) return setError('Choisissez un jour et une heure.');
    setPending(true);
    try {
      await onPropose(parisIso(day, time), message.trim() || null);
      setDay('');
      setTime('');
      setMessage('');
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : SERVER_MESSAGE);
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Proposer un autre créneau</DialogTitle>
          <DialogDescription>
            Le visiteur reçoit un email et accepte le créneau ou annule la visite depuis son espace.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="propose-day" className="text-[13px] font-medium">
              Jour
            </Label>
            <Input
              id="propose-day"
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="propose-time" className="text-[13px] font-medium">
              Heure
            </Label>
            <Input
              id="propose-time"
              type="time"
              step={300}
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="propose-message" className="text-[13px] font-medium">
              Message au visiteur (facultatif)
            </Label>
            <Textarea
              id="propose-message"
              value={message}
              maxLength={500}
              placeholder="Par exemple : je ne suis pas disponible le matin."
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
        </div>
        {error ? <FormAlert>{error}</FormAlert> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button disabled={pending} onClick={() => void submit()}>
            {pending ? 'Envoi…' : 'Proposer ce créneau'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
