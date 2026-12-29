'use client';

import { XIcon } from 'lucide-react';
import { useActionState, useState, useTransition } from 'react';
import { VITAL_NAMES, VITAL_RANGES } from '@medicalos/validations';
import { Fact, Facts, Section } from '@/components/section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { formatDateTime } from '@/lib/agenda';
import { vitalRows, type VitalSigns } from '@/lib/encounters';
import { addVitalSigns, removeVitalSigns, type EncounterFormState } from '../actions';

interface Props { encounterId: string; vitalSigns: VitalSigns[]; canRecord: boolean; timeZone: string }

/** Signos vitales de la consulta: cada toma en su recuadro. Mientras no se firme, otra se agrega en un panel. */
export function Vitals({ encounterId, vitalSigns, canRecord, timeZone }: Props) {
  const [removing, startRemoving] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <Section title="Signos vitales" action={canRecord && <AddVitals encounterId={encounterId} />}>
      {message && <Alert variant="destructive" className="mb-2"><AlertDescription>{message}</AlertDescription></Alert>}
      {vitalSigns.length === 0 ? <p className="text-muted-foreground">Sin signos vitales.</p> : (
        <ul className="flex flex-col gap-4">
          {vitalSigns.map((vitals) => (
            <li key={vitals.id}>
              <Facts>{vitalRows(vitals).map(([label, value]) => <Fact key={label} label={label}>{value}</Fact>)}</Facts>
              <div className="mt-1.5 flex min-h-7 items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                <p>{formatDateTime(vitals.measuredAt, timeZone)} · {vitals.recordedBy.firstName} {vitals.recordedBy.lastName}</p>
                {canRecord && (
                  <Button type="button" variant="ghost" size="icon-sm" className="-mr-1.5" disabled={removing} aria-label="Quitar esta toma" title="Quitar esta toma"
                    onClick={() => startRemoving(async () => setMessage(await removeVitalSigns(encounterId, vitals.id)))}>
                    <XIcon />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function AddVitals({ encounterId }: { encounterId: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<EncounterFormState, FormData>(async (prev, formData) => {
    const next = await addVitalSigns(encounterId, prev, formData);
    if (next.added) setOpen(false);
    return next;
  }, {});

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild><Button type="button" variant="ghost" size="sm" className="-mr-2.5">Agregar toma</Button></SheetTrigger>
      <SheetContent>
        <form action={formAction} key={JSON.stringify(state)} noValidate className="flex min-h-0 flex-1 flex-col text-sm">
          <header className="px-6 pt-6 pr-16 pb-4">
            <SheetTitle className="text-lg font-semibold tracking-[-0.01em]">Signos vitales</SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">Captura solo lo que mediste.</SheetDescription>
          </header>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
            {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
            <div className="grid grid-cols-2 items-start gap-4">
              {VITAL_NAMES.map((name) => {
                const { label, unit } = VITAL_RANGES[name];
                const error = state.fieldErrors?.[name];
                return (
                  <Field key={name} data-invalid={error ? true : undefined}>
                    <FieldLabel htmlFor={name}><span>{label} ({unit})</span></FieldLabel>
                    <Input id={name} name={name} inputMode="decimal" autoComplete="off" maxLength={7} defaultValue={state.values?.[name] ?? ''}
                      aria-invalid={error ? true : undefined} aria-describedby={error ? `${name}-error` : undefined} />
                    {error && <FieldError id={`${name}-error`}>{error}</FieldError>}
                  </Field>
                );
              })}
            </div>
          </div>
          <footer className="flex justify-end gap-2 border-t px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar signos vitales'}</Button>
          </footer>
        </form>
      </SheetContent>
    </Sheet>
  );
}
