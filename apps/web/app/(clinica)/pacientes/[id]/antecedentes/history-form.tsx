'use client';

import Link from 'next/link';
import { useActionState, type ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import {
  BLOOD_TYPE_LABELS, HISTORY_TEXT_FIELDS, OBSTETRIC_FIELDS, SUBSTANCE_USE_LABELS, type BloodType, type SubstanceUse,
} from '@/lib/medical-record';
import type { MedicalFormState } from '../medical-actions';

interface Props {
  action:        (prev: MedicalFormState, formData: FormData) => Promise<MedicalFormState>;
  initial:       Record<string, string>;
  /** Muestra los antecedentes gineco-obstétricos */
  showObstetric: boolean;
  cancelHref:    string;
}

/** Antecedentes de la historia clínica (NOM-004): campos fijos, todos opcionales. */
export function HistoryForm({ action, initial, showObstetric, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const error = (name: string) => state.fieldErrors?.[name];
  const control = (name: string) => ({
    id: name, name, defaultValue: state.values?.[name] ?? initial[name] ?? '',
    'aria-invalid': error(name) ? true : undefined,
    'aria-describedby': error(name) ? `${name}-error` : undefined,
  });
  const field = (name: string, label: string, input: ReactNode, className?: string) => (
    <Field data-invalid={error(name) ? true : undefined} className={className}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      {input}
      {error(name) && <FieldError id={`${name}-error`}>{error(name)}</FieldError>}
    </Field>
  );
  const substance = (name: 'smoking' | 'alcohol', label: string) => field(name, label, (
    <NativeSelect {...control(name)} className="w-full">
      <NativeSelectOption value="">Sin especificar</NativeSelectOption>
      {(Object.keys(SUBSTANCE_USE_LABELS) as SubstanceUse[]).map((value) => (
        <NativeSelectOption key={value} value={value}>{SUBSTANCE_USE_LABELS[value]}</NativeSelectOption>
      ))}
    </NativeSelect>
  ));

  return (
    <form action={formAction} key={JSON.stringify(state.values ?? {})} noValidate>
      <Card>
        <CardContent className="flex flex-col gap-6">
          {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}

          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-3">
            {field('bloodType', 'Tipo de sangre', (
              <NativeSelect {...control('bloodType')} className="w-full">
                <NativeSelectOption value="">Sin especificar</NativeSelectOption>
                {(Object.keys(BLOOD_TYPE_LABELS) as BloodType[]).map((value) => (
                  <NativeSelectOption key={value} value={value}>{BLOOD_TYPE_LABELS[value]}</NativeSelectOption>
                ))}
              </NativeSelect>
            ))}
            {substance('smoking', 'Tabaquismo')}
            {substance('alcohol', 'Alcohol')}
          </div>

          {HISTORY_TEXT_FIELDS.map(([name, label, placeholder]) =>
            <div key={name}>{field(name, label, <Textarea {...control(name)} rows={2} maxLength={2000} placeholder={placeholder} />)}</div>)}

          {showObstetric && (
            <fieldset className="flex flex-col gap-4">
              <legend className="mb-3 text-sm font-medium">Gineco-obstétricos</legend>
              <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-5">
                {OBSTETRIC_FIELDS.map(([name, label, min, max]) =>
                  <div key={name}>{field(name, label, <Input {...control(name)} type="number" inputMode="numeric" min={min} max={max} />)}</div>)}
              </div>
              {field('gynecoObstetricNotes', 'Notas gineco-obstétricas',
                <Textarea {...control('gynecoObstetricNotes')} rows={2} maxLength={2000} placeholder="Ciclos, método anticonceptivo, menopausia…" />)}
            </fieldset>
          )}

          {field('notes', 'Observaciones', <Textarea {...control('notes')} rows={2} maxLength={2000} />)}
        </CardContent>
        <CardFooter className="justify-end gap-2 border-t">
          <Button asChild variant="outline"><Link href={cancelHref}>Cancelar</Link></Button>
          <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar antecedentes'}</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
