'use client';

import { useEffect, useId, useState, useTransition, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

interface Props {
  /** Nombre accesible del campo */
  label:        string;
  initial?:     string;
  maxLength:    number;
  placeholder?: string;
  submit:       string;
  onSave:       (name: string) => Promise<{ error?: string }>;
  /** Al guardar o cancelar */
  onClose:      () => void;
  /** `id` del botón que lo abrió: el foco regresa ahí */
  returnTo:     string;
  /** Algo más que se guarda con el nombre, debajo del campo */
  children?:    ReactNode;
  /** Cambió lo de `children`: se guarda aunque el nombre sea el mismo */
  changed?:     boolean;
}

/** Un nombre que se agrega o se cambia en su propio renglón. Escape cancela. */
export function NameEditor({ label, initial = '', maxLength, placeholder, submit, onSave, onClose, returnTo, children, changed = false }: Props) {
  const id = useId();
  const [name, setName]   = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  useEffect(() => () => { requestAnimationFrame(() => document.getElementById(returnTo)?.focus()); }, [returnTo]);

  return (
    <form noValidate className="flex flex-col gap-1.5" onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() === initial && initial && !changed) return onClose();
        startTransition(async () => {
          const result = await onSave(name);
          setError(result.error);
          if (!result.error) onClose();
        });
      }}>
      <div className="flex flex-wrap items-center gap-2">
        {/* Aparece porque la persona lo pidió: el foco va al campo */}
        <Input autoFocus value={name} maxLength={maxLength} placeholder={placeholder} autoComplete="off" aria-label={label}
          aria-invalid={error ? true : undefined} aria-describedby={error ? id : undefined}
          onChange={(event) => setName(event.target.value)} className="min-w-0 flex-1 basis-48" />
        <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : submit}</Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>Cancelar</Button>
      </div>
      {error && <FieldError id={id}>{error}</FieldError>}
      {children}
    </form>
  );
}
