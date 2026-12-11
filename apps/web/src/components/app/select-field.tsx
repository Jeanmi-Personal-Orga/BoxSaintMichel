import { ChevronDown } from 'lucide-react';
import { type ComponentProps, useId } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from 'cn';

/**
 * Liste déroulante native, présentée comme les champs de la charte. Native plutôt que
 * composée : le téléphone ouvre son propre sélecteur, et le clavier fonctionne partout.
 */
export function SelectField({
  label,
  error,
  hint,
  id,
  className,
  children,
  ...select
}: ComponentProps<'select'> & { label: string; error?: string; hint?: string }) {
  const generated = useId();
  const fieldId = id ?? generated;
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={fieldId} className="text-[13px] leading-5 font-medium">
        {label}
      </Label>
      <div className="relative">
        <select
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-11 w-full appearance-none rounded-md border border-input bg-card pr-10 pl-3 text-base outline-none md:text-sm',
            'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
            'aria-invalid:border-destructive aria-invalid:ring-destructive/20',
            className,
          )}
          {...select}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden
          strokeWidth={1.5}
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
      </div>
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
