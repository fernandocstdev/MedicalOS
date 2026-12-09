'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import type { UserRoleName } from '@medicalos/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { ROLE_HINTS, ROLE_OPTIONS } from '@/lib/users';
import type { UserFormState } from './actions';

type FieldName = 'firstName' | 'lastName' | 'email' | 'role';

interface Props {
  action:      (prev: UserFormState, formData: FormData) => Promise<UserFormState>;
  initial:     Record<FieldName, string>;
  submitLabel: string;
  /** Alta: el correo se captura; en edición se muestra fijo */
  withEmail:   boolean;
  cancelHref?: string;
  /** El rol no se puede cambiar (es la propia cuenta) */
  roleLocked?: string;
}

/** Nombre, apellidos, correo (solo al invitar) y rol de una persona del equipo. */
export function UserForm({ action, initial, submitLabel, withEmail, cancelHref, roleLocked }: Props) {
  const [state, formAction, pending] = useActionState<UserFormState, FormData>(action, {});
  const [role, setRole] = useState(state.values?.role ?? initial.role);
  const error = (name: FieldName) => state.fieldErrors?.[name];
  const value = (name: FieldName) => state.values?.[name] ?? initial[name];

  const describedBy = (name: FieldName, hint?: boolean) =>
    error(name) ? `${name}-error` : hint ? `${name}-hint` : undefined;

  const input = (name: FieldName, label: string, props: React.ComponentProps<typeof Input>) => (
    <Field data-invalid={error(name) ? true : undefined}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input id={name} name={name} defaultValue={value(name)} aria-invalid={error(name) ? true : undefined}
        aria-describedby={describedBy(name)} {...props} />
      {error(name) && <FieldError id={`${name}-error`}>{error(name)}</FieldError>}
    </Field>
  );

  return (
    <form action={formAction} key={JSON.stringify(state.values ?? {})} noValidate>
      <Card>
        <CardContent className="flex flex-col gap-5">
          {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
          {state.saved && <Alert><AlertDescription>Cambios guardados.</AlertDescription></Alert>}
          <div className="grid gap-5 sm:grid-cols-2">
            {input('firstName', 'Nombre', { required: true, maxLength: 100, autoComplete: 'off' })}
            {input('lastName', 'Apellidos', { required: true, maxLength: 100, autoComplete: 'off' })}
          </div>
          {withEmail && (
            <Field data-invalid={error('email') ? true : undefined}>
              <FieldLabel htmlFor="email">Correo</FieldLabel>
              <Input id="email" name="email" type="email" inputMode="email" autoComplete="off" required maxLength={320}
                defaultValue={value('email')} aria-invalid={error('email') ? true : undefined} aria-describedby={describedBy('email', true)} />
              {error('email')
                ? <FieldError id="email-error">{error('email')}</FieldError>
                : <FieldDescription id="email-hint">Le llegará una invitación para crear su cuenta o entrar con la que ya tenga.</FieldDescription>}
            </Field>
          )}
          <Field data-invalid={error('role') ? true : undefined}>
            <FieldLabel htmlFor="role">Rol</FieldLabel>
            {roleLocked ? (
              <>
                <input type="hidden" name="role" value={initial.role} />
                <Input id="role" value={roleLocked} disabled aria-describedby="role-hint" />
                <FieldDescription id="role-hint">No puedes cambiar tu propio rol.</FieldDescription>
              </>
            ) : (
              <>
                <NativeSelect id="role" name="role" className="w-full" value={role} required
                  onChange={(event) => setRole(event.target.value)}
                  aria-invalid={error('role') ? true : undefined} aria-describedby={describedBy('role', true)}>
                  <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
                  {ROLE_OPTIONS.map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}
                </NativeSelect>
                {error('role')
                  ? <FieldError id="role-error">{error('role')}</FieldError>
                  : role && <FieldDescription id="role-hint">{ROLE_HINTS[role as UserRoleName]}</FieldDescription>}
              </>
            )}
          </Field>
        </CardContent>
        <CardFooter className="justify-end gap-2 border-t">
          {cancelHref && <Button asChild variant="outline"><Link href={cancelHref}>Cancelar</Link></Button>}
          <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : submitLabel}</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
