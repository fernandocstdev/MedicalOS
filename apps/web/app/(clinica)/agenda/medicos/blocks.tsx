'use client';

import { Trash2Icon } from 'lucide-react';
import { startTransition, useActionState, useState, useTransition } from 'react';
import { FormFrame } from '@/components/form-frame';
import { Section } from '@/components/section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { formatDateTime, type ScheduleBlock } from '@/lib/agenda';
import { addBlock, deleteBlock, type FormState } from './actions';
import { useEditing } from './use-editing';

interface Props {
  providerId: string;
  blocks:     ScheduleBlock[];
  timeZone:   string;
  canManage:  boolean;
}

/** Bloqueos vigentes y futuros (vacaciones, congresos…); el formulario aparece al pedirlo. */
export function Blocks({ providerId, blocks, timeZone, canManage }: Props) {
  const { editing, open, close, triggerId, formRef } = useEditing();
  const [removing, startRemoving] = useTransition();
  const [removeError, setRemoveError] = useState<string>();

  return (
    <Section title="Bloqueos" description="Periodos en los que no se agendan citas: vacaciones, congresos, juntas."
      action={canManage && !editing && <Button id={triggerId} type="button" variant="outline" size="sm" onClick={open}>Bloquear periodo</Button>}>
      {editing && (
        <div ref={formRef} tabIndex={-1} role="group" aria-label="Bloquear periodo" className="mb-2.5 rounded-xl bg-muted p-4 outline-none">
          <BlockForm providerId={providerId} onClose={close} />
        </div>
      )}
      {removeError && <Alert variant="destructive" className="mb-2.5"><AlertDescription>{removeError}</AlertDescription></Alert>}
      {blocks.length === 0 ? (
        <p className="text-muted-foreground">Sin bloqueos próximos.</p>
      ) : (
        <ul className="divide-y border-t">
          {blocks.map((block) => {
            const period = `${formatDateTime(block.startsAt, timeZone)} al ${formatDateTime(block.endsAt, timeZone)}`;
            return (
              <li key={block.id} className="flex min-h-12 items-center justify-between gap-3 py-1.5">
                <span className="min-w-0">
                  <span className="block font-medium tabular-nums">{period}</span>
                  {block.reason && <span className="block text-xs wrap-anywhere text-muted-foreground">{block.reason}</span>}
                </span>
                {canManage && (
                  <Button type="button" variant="ghost" size="icon" disabled={removing} aria-label={`Quitar bloqueo del ${period}`} title="Quitar bloqueo"
                    onClick={() => startRemoving(async () => setRemoveError((await deleteBlock(providerId, block.id)).error))}>
                    <Trash2Icon strokeWidth={1.75} />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function BlockForm({ providerId, onClose }: { providerId: string; onClose: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await addBlock(providerId, prev, formData);
    if (result.saved) startTransition(onClose);
    return result;
  }, {});
  const error = (name: string) => state.fieldErrors?.[name];
  const control = (name: string) => ({
    id: `block-${name}`, name, defaultValue: state.values?.[name] ?? '',
    'aria-invalid': error(name) ? true : undefined,
    'aria-describedby': error(name) ? `block-${name}-error` : undefined,
  });

  return (
    <form action={formAction} key={JSON.stringify(state.values ?? {})} noValidate>
      <FormFrame errors={pending ? undefined : state.fieldErrors} actions={
        <>
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Bloquear'}</Button>
        </>
      }>
        {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          {([['startsAt', 'Desde'], ['endsAt', 'Hasta']] as const).map(([name, label]) => (
            <Field key={name} data-invalid={error(name) ? true : undefined}>
              <FieldLabel htmlFor={`block-${name}`}>{label}</FieldLabel>
              <Input {...control(name)} type="datetime-local" step={300} required />
              {error(name) && <FieldError id={`block-${name}-error`}>{error(name)}</FieldError>}
            </Field>
          ))}
          <Field data-invalid={error('reason') ? true : undefined} className="sm:col-span-2">
            <FieldLabel htmlFor="block-reason">Motivo</FieldLabel>
            <Input {...control('reason')} maxLength={200} placeholder="Vacaciones, congreso…" />
            {error('reason') ? <FieldError id="block-reason-error">{error('reason')}</FieldError> : <FieldDescription>Opcional</FieldDescription>}
          </Field>
        </div>
      </FormFrame>
    </form>
  );
}
