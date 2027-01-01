'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, type ReactNode } from 'react';
import { FormHeader, FormSection } from '@/components/form-section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import {
  BLOOD_TYPE_LABELS, HISTORY_TEXT_FIELDS, OBSTETRIC_FIELDS, SUBSTANCE_USE_LABELS, type BloodType, type SubstanceUse,
} from '@/lib/medical-record';
import type { MedicalFormState } from '../medical-actions';

interface Props {
  patientName:   string;
  action:        (prev: MedicalFormState, formData: FormData) => Promise<MedicalFormState>;
  initial:       Record<string, string>;
  /** Muestra los antecedentes gineco-obstétricos */
  showObstetric: boolean;
  cancelHref:    string;
}

/** Antecedentes de la historia clínica (NOM-004): campos fijos, todos opcionales. */
export function HistoryForm({ patientName, action, initial, showObstetric, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const form   = useRef<HTMLFormElement>(null);
  const alerts = useRef<HTMLDivElement>(null);
  // El botón está arriba: si algo falló, se lleva la vista hasta ahí
  useEffect(() => {
    if (state.formError) alerts.current?.scrollIntoView({ block: 'start' });
    else if (state.fieldErrors) {
      const field = form.current?.querySelector<HTMLElement>('[aria-invalid=true]');
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: 'center' }); // Centrado, para que también se lea su mensaje
    }
  }, [state]);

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
  const textarea = (name: string, label: string, placeholder?: string) =>
    field(name, label, <Textarea {...control(name)} rows={2} maxLength={2000} placeholder={placeholder} className="min-h-16" />, 'sm:col-span-2');
  const text = (name: (typeof HISTORY_TEXT_FIELDS)[number][0]) => {
    const [, label, placeholder] = HISTORY_TEXT_FIELDS.find(([key]) => key === name)!;
    return textarea(name, label, placeholder);
  };
  const substance = (name: 'smoking' | 'alcohol', label: string) => field(name, label, (
    <NativeSelect {...control(name)} className="w-full">
      <NativeSelectOption value="">Sin especificar</NativeSelectOption>
      {(Object.keys(SUBSTANCE_USE_LABELS) as SubstanceUse[]).map((value) => (
        <NativeSelectOption key={value} value={value}>{SUBSTANCE_USE_LABELS[value]}</NativeSelectOption>
      ))}
    </NativeSelect>
  ));

  return (
    <form ref={form} action={formAction} key={JSON.stringify(state.values ?? {})} noValidate className="text-sm">
      <FormHeader title="Antecedentes" description={`${patientName}. Todos los campos son opcionales.`}>
        <Button asChild variant="outline"><Link href={cancelHref}>Cancelar</Link></Button>
        <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar antecedentes'}</Button>
      </FormHeader>

      {state.formError && (
        <div ref={alerts} className="scroll-mt-32 pb-6"><Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert></div>
      )}

      <FormSection title="Generales" description="Lo que conviene saber de un vistazo.">
        <div className="grid gap-x-3.5 gap-y-4 sm:col-span-2 sm:grid-cols-3">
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
      </FormSection>

      <FormSection title="Enfermedades" description="De su familia y propias.">
        {text('familyHistory')}
        {text('chronicConditions')}
      </FormSection>

      <FormSection title="Cirugías y hospitalizaciones" description="Con el año, si lo recuerda.">
        {text('surgicalHistory')}
        {text('otherPathological')}
      </FormSection>

      <FormSection title="Estilo de vida" description="Cómo vive día a día.">
        {text('nonPathological')}
      </FormSection>

      {showObstetric && (
        <FormSection title="Gineco-obstétricos" description="Embarazos y ciclos.">
          <div className="grid grid-cols-3 gap-x-3.5 gap-y-4 sm:col-span-2 sm:grid-cols-5">
            {OBSTETRIC_FIELDS.map(([name, label, min, max]) =>
              <div key={name}>{field(name, label, <Input {...control(name)} type="number" inputMode="numeric" min={min} max={max} />)}</div>)}
          </div>
          {textarea('gynecoObstetricNotes', 'Notas gineco-obstétricas', 'Ciclos, método anticonceptivo, menopausia…')}
        </FormSection>
      )}

      <FormSection title="Observaciones" description="Cualquier otra cosa importante.">
        {textarea('notes', 'Observaciones')}
      </FormSection>
    </form>
  );
}
