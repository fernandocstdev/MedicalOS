'use client';

import Link from 'next/link';
import { useActionState, type ReactNode } from 'react';
import { StepActions } from '@/components/onboarding-shell';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { StaffUser } from '@/lib/agenda';
import type { FormState } from './actions';

interface Props {
  action:      (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?:    { specialty: string; licenseNumber: string; degreeInstitution: string; defaultDuration: string };
  /** Solo al dar de alta: usuarios que pueden recibir perfil de médico */
  users?:      StaffUser[];
  cancelHref?: string;
  /** Especialidades del catálogo, como sugerencias */
  specialties: string[];
  /** Texto del botón, si no es el de siempre */
  submitLabel?: string;
  /** Configuración inicial: regresar y saltar, junto al botón de guardar */
  nav?: ReactNode;
}

/** Alta y edición del perfil del médico: especialidad, cédula y duración de la consulta. */
export function ProviderProfileForm({ action, initial, users, cancelHref, specialties, submitLabel, nav }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const isNew = Boolean(users);
  const value = (name: string) =>
    state.values?.[name] ?? initial?.[name as keyof typeof initial] ?? (name === 'defaultDuration' ? '30' : '');
  const error = (name: string) => state.fieldErrors?.[name];
  const control = (name: string) => ({
    id: name, name, defaultValue: value(name),
    'aria-invalid': error(name) ? true : undefined,
    'aria-describedby': error(name) ? `${name}-error` : undefined,
  });
  const field = (name: string, label: string, input: ReactNode, hint?: string) => (
    <Field data-invalid={error(name) ? true : undefined}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      {input}
      {error(name) ? <FieldError id={`${name}-error`}>{error(name)}</FieldError> : hint && <FieldDescription>{hint}</FieldDescription>}
    </Field>
  );

  const actions = (
    <>
      {cancelHref && <Button asChild variant="outline"><Link href={cancelHref}>Cancelar</Link></Button>}
      <Button type="submit" disabled={pending}>
        {pending ? 'Guardando…' : submitLabel ?? (isNew ? 'Agregar médico' : 'Guardar perfil')}
      </Button>
    </>
  );

  return (
    <form action={formAction} key={JSON.stringify(state.values ?? {})} noValidate className="flex flex-col gap-5">
      {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
      {state.saved && !isNew && <Alert><AlertDescription>Perfil actualizado.</AlertDescription></Alert>}

      {users && field('userId', 'Usuario', (
        <NativeSelect {...control('userId')} required className="w-full">
          <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
          {users.map((user) => (
            <NativeSelectOption key={user.id} value={user.id}>{user.firstName} {user.lastName} · {user.email}</NativeSelectOption>
          ))}
        </NativeSelect>
      ), 'La persona que dará consulta. Debe tener cuenta en la clínica.')}

      <datalist id="specialties">{specialties.map((name) => <option key={name} value={name} />)}</datalist>
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-3">
        {field('specialty', 'Especialidad', <Input {...control('specialty')} required maxLength={100} placeholder="Medicina general" list="specialties" />)}
        {field('licenseNumber', 'Cédula profesional', <Input {...control('licenseNumber')} required inputMode="numeric" maxLength={8} />, '6 a 8 dígitos')}
        {field('defaultDuration', 'Duración de la consulta', <Input {...control('defaultDuration')} type="number" min={5} max={240} step={5} required />, 'Minutos')}
      </div>
      {field('degreeInstitution', 'Institución que expidió el título', <Input {...control('degreeInstitution')} maxLength={150} placeholder="Universidad Nacional Autónoma de México" />, 'Se imprime en recetas y constancias')}

      {nav ? <StepActions nav={nav}>{actions}</StepActions> : <div className="flex justify-end gap-2">{actions}</div>}
    </form>
  );
}
