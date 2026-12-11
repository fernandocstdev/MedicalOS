'use client';

import { XIcon } from 'lucide-react';
import { useActionState, useState, useTransition } from 'react';
import { VITAL_NAMES, VITAL_RANGES } from '@medicalos/validations';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { formatDateTime } from '@/lib/agenda';
import { vitalRows, type VitalSigns } from '@/lib/encounters';
import { addVitalSigns, removeVitalSigns, type EncounterFormState } from '../actions';

interface Props { encounterId: string; vitalSigns: VitalSigns[]; canRecord: boolean; timeZone: string }

/** Signos vitales de la consulta: las tomas y, mientras no se firme, el formulario para agregar otra. */
export function VitalsCard({ encounterId, vitalSigns, canRecord, timeZone }: Props) {
  const [open, setOpen] = useState(canRecord && vitalSigns.length === 0);
  const [removing, startRemoving] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState<EncounterFormState, FormData>(async (prev, formData) => {
    const next = await addVitalSigns(encounterId, prev, formData);
    if (next.added) setOpen(false);
    return next;
  }, {});

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>Signos vitales</CardTitle>
        {canRecord && !open && <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>Agregar toma</Button>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {message && <Alert variant="destructive"><AlertDescription>{message}</AlertDescription></Alert>}
        {vitalSigns.length === 0 && !open && <p className="text-sm text-muted-foreground">Sin signos vitales.</p>}
        {vitalSigns.length > 0 && (
          <ul className="flex flex-col divide-y">
            {vitalSigns.map((vitals) => (
              <li key={vitals.id} className="flex items-start justify-between gap-2 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                    {vitalRows(vitals).map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-medium tabular-nums">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {formatDateTime(vitals.measuredAt, timeZone)} · {vitals.recordedBy.firstName} {vitals.recordedBy.lastName}
                  </p>
                </div>
                {canRecord && (
                  <Button type="button" variant="ghost" size="icon-sm" disabled={removing} aria-label="Quitar esta toma"
                    onClick={() => startRemoving(async () => setMessage(await removeVitalSigns(encounterId, vitals.id)))}>
                    <XIcon />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        {open && canRecord && (
          <form action={formAction} key={JSON.stringify(state)} noValidate className="flex flex-col gap-4">
            {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
            <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
              {VITAL_NAMES.map((name) => {
                const { label, unit } = VITAL_RANGES[name];
                const error = state.fieldErrors?.[name];
                return (
                  <Field key={name} data-invalid={error ? true : undefined}>
                    <FieldLabel htmlFor={name}>{label} <span className="font-normal text-muted-foreground">({unit})</span></FieldLabel>
                    <Input id={name} name={name} inputMode="decimal" autoComplete="off" maxLength={7} defaultValue={state.values?.[name] ?? ''}
                      aria-invalid={error ? true : undefined} aria-describedby={error ? `${name}-error` : undefined} />
                    {error && <FieldError id={`${name}-error`}>{error}</FieldError>}
                  </Field>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" variant="outline" disabled={pending}>{pending ? 'Guardando…' : 'Guardar signos vitales'}</Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
