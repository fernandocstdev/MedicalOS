'use client';

import { Trash2Icon } from 'lucide-react';
import { useActionState, useState, useTransition } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { formatDateTime, type ScheduleBlock } from '@/lib/agenda';
import { addBlock, deleteBlock, type FormState } from '../actions';

interface Props {
  providerId: string;
  blocks:     ScheduleBlock[];
  timeZone:   string;
  canManage:  boolean;
}

/** Bloqueos vigentes y futuros (vacaciones, congresos…) y formulario para agregar uno. */
export function Blocks({ providerId, blocks, timeZone, canManage }: Props) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(addBlock.bind(null, providerId), {});
  const [removing, startRemoving] = useTransition();
  const [removeError, setRemoveError] = useState<string>();
  const error = (name: string) => state.fieldErrors?.[name];
  const control = (name: string) => ({
    id: `block-${name}`, name, defaultValue: state.values?.[name] ?? '',
    'aria-invalid': error(name) ? true : undefined,
    'aria-describedby': error(name) ? `block-${name}-error` : undefined,
  });

  return (
    <div className="flex flex-col gap-4">
      {blocks.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin bloqueos próximos.</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border">
          {blocks.map((block) => (
            <li key={block.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span>
                {formatDateTime(block.startsAt, timeZone)} – {formatDateTime(block.endsAt, timeZone)}
                {block.reason && <span className="text-muted-foreground"> · {block.reason}</span>}
              </span>
              {canManage && (
                <Button variant="ghost" size="icon" disabled={removing} aria-label="Quitar bloqueo"
                  onClick={() => startRemoving(async () => setRemoveError((await deleteBlock(providerId, block.id)).error))}>
                  <Trash2Icon />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {removeError && <Alert variant="destructive"><AlertDescription>{removeError}</AlertDescription></Alert>}

      {canManage && (
        <form action={formAction} key={JSON.stringify(state.values ?? {}) + String(state.savedAt ?? '')} noValidate
          className="flex flex-col gap-4 border-t pt-4">
          {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
          <div className="grid gap-x-4 gap-y-4 sm:grid-cols-3">
            {([['startsAt', 'Desde'], ['endsAt', 'Hasta']] as const).map(([name, label]) => (
              <Field key={name} data-invalid={error(name) ? true : undefined}>
                <FieldLabel htmlFor={`block-${name}`}>{label}</FieldLabel>
                <Input {...control(name)} type="datetime-local" step={300} required />
                {error(name) && <FieldError id={`block-${name}-error`}>{error(name)}</FieldError>}
              </Field>
            ))}
            <Field data-invalid={error('reason') ? true : undefined}>
              <FieldLabel htmlFor="block-reason">Motivo</FieldLabel>
              <Input {...control('reason')} maxLength={200} placeholder="Vacaciones, congreso…" />
              {error('reason') && <FieldError id="block-reason-error">{error('reason')}</FieldError>}
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="outline" disabled={pending}>{pending ? 'Guardando…' : 'Bloquear'}</Button>
          </div>
        </form>
      )}
    </div>
  );
}
