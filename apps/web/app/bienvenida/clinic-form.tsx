'use client';

import { useActionState, type ReactNode } from 'react';
import { CLINIC_TIME_ZONES } from '@medicalos/types';
import { FormFrame } from '@/components/form-frame';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { ClinicStepState } from './actions';

type FieldName = 'address' | 'phone' | 'timezone';

interface Props {
  action:  (prev: ClinicStepState, formData: FormData) => Promise<ClinicStepState>;
  initial: Record<FieldName, string>;
  /** Regresar y saltar, junto al botón de guardar */
  nav:     ReactNode;
}

/** Paso 1: dónde está el consultorio y en qué zona horaria trabaja. */
export function ClinicForm({ action, initial, nav }: Props) {
  const [state, formAction, pending] = useActionState<ClinicStepState, FormData>(action, {});
  const error = (name: FieldName) => state.fieldErrors?.[name];
  const control = (name: FieldName) => ({
    id: name, name, defaultValue: state.values?.[name] ?? initial[name],
    'aria-invalid': error(name) ? true : undefined,
    'aria-describedby': error(name) ? `${name}-error` : `${name}-hint`,
  });
  const field = (name: FieldName, label: string, input: ReactNode, hint: string) => (
    <Field data-invalid={error(name) ? true : undefined}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      {input}
      {error(name) ? <FieldError id={`${name}-error`}>{error(name)}</FieldError> : <FieldDescription id={`${name}-hint`}>{hint}</FieldDescription>}
    </Field>
  );
  const known = CLINIC_TIME_ZONES.some(({ value }) => value === initial.timezone);

  return (
    <form action={formAction} key={JSON.stringify(state.values ?? {})} noValidate>
      <FormFrame nav={nav} actions={<Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar y continuar'}</Button>}>
        {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
        {field('address', 'Domicilio', <Input {...control('address')} required maxLength={300} autoComplete="street-address" />,
          'Calle, número, colonia, municipio o alcaldía y estado')}
        {field('phone', 'Teléfono', <Input {...control('phone')} type="tel" inputMode="tel" autoComplete="tel" />, 'Opcional, 10 dígitos')}
        {field('timezone', 'Zona horaria', (
          <NativeSelect {...control('timezone')} className="w-full">
            {!known && <NativeSelectOption value={initial.timezone}>{initial.timezone.replaceAll('_', ' ')}</NativeSelectOption>}
            {CLINIC_TIME_ZONES.map(({ value, label }) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
        ), 'Es la hora de tu agenda. No se puede cambiar cuando ya hay citas.')}
      </FormFrame>
    </form>
  );
}
