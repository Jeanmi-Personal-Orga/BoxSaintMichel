import { type ComponentProps, useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Champ de la charte : libellé au-dessus, champ de 44 px, message d'erreur en dessous. */
export function FormField({
  label,
  error,
  hint,
  id,
  ...input
}: ComponentProps<typeof Input> & { label: string; error?: string; hint?: string }) {
  const generated = useId();
  const fieldId = id ?? generated;
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={fieldId} className="text-[13px] leading-5 font-medium">
        {label}
      </Label>
      <Input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...input}
      />
      {error ? (
        <p id={`${fieldId}-error`} className="text-[13px] leading-5 text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fieldId}-hint`} className="text-[12px] leading-4 text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
