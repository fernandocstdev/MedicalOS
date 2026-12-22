'use client';

import { useActionState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { savePrivacySettings, type PrivacySettingsState } from './actions';

type FieldName = 'legalName' | 'privacyAddress' | 'privacyEmail' | 'privacyPhone';

interface Props {
  initial: Record<FieldName, string>;
  action?: typeof savePrivacySettings;
}

export function PrivacyForm({ initial, action = savePrivacySettings }: Props) {
  const [state, formAction, pending] = useActionState<PrivacySettingsState, FormData>(action, {});
  const error = (name: FieldName) => state.fieldErrors?.[name];

  const field = (name: FieldName, label: string, props: React.ComponentProps<typeof Input>, hint?: string) => (
    <Field data-invalid={error(name) ? true : undefined}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input
        id={name} name={name} defaultValue={state.values?.[name] ?? initial[name]}
        aria-invalid={error(name) ? true : undefined}
        aria-describedby={error(name) ? `${name}-error` : undefined}
        {...props}
      />
      {error(name)
        ? <FieldError id={`${name}-error`}>{error(name)}</FieldError>
        : hint && <FieldDescription>{hint}</FieldDescription>}
    </Field>
  );

  return (
    <form action={formAction} key={JSON.stringify(state.values ?? {})} noValidate>
      <Card>
        <CardContent className="flex flex-col gap-5">
          {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
          {state.saved && <Alert><AlertDescription>Aviso de privacidad actualizado.</AlertDescription></Alert>}
          {field('legalName', 'Razón social o nombre del responsable', { required: true, maxLength: 200 },
            'Persona física o moral responsable de los datos, p. ej. “Clínica ABC, S.C.”')}
          {field('privacyAddress', 'Domicilio', { required: true, maxLength: 500 },
            'Calle, número, colonia, municipio o alcaldía, estado y código postal')}
          {field('privacyEmail', 'Correo para solicitudes de privacidad', { type: 'email', required: true },
            'Aquí llegarán las solicitudes ARCO y de revocación del consentimiento')}
          {field('privacyPhone', 'Teléfono', { type: 'tel', inputMode: 'tel' }, 'Opcional, 10 dígitos')}
        </CardContent>
        <CardFooter className="justify-end border-t">
          <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar y publicar'}</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
