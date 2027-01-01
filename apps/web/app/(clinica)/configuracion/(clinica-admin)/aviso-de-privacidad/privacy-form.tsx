'use client';

import Link from 'next/link';
import { useActionState, type ReactNode } from 'react';
import { FormFrame } from '@/components/form-frame';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { savePrivacySettings, type PrivacySettingsState } from './actions';

type FieldName = 'legalName' | 'privacyAddress' | 'privacyEmail' | 'privacyPhone';

interface Props {
  initial: Record<FieldName, string>;
  action?: typeof savePrivacySettings;
  /** Configuración inicial: regresar y saltar, junto al botón de guardar */
  nav?:    ReactNode;
  /** Dónde se consulta el aviso ya publicado */
  noticeHref?: string;
}

export function PrivacyForm({ initial, action = savePrivacySettings, nav, noticeHref }: Props) {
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
      <FormFrame nav={nav} errors={state.fieldErrors} actions={(
        <>
          {noticeHref && <Button asChild variant="outline"><Link href={noticeHref} target="_blank">Ver aviso</Link></Button>}
          <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : nav ? 'Publicar y continuar' : 'Guardar y publicar'}</Button>
        </>
      )}>
        {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
        {state.saved && <Alert role="status"><AlertDescription>Aviso de privacidad actualizado.</AlertDescription></Alert>}
        {field('legalName', 'Nombre o razón social', { required: true, maxLength: 200 },
          'Persona física o moral responsable de los datos, p. ej. “Clínica ABC, S.C.”')}
        {field('privacyAddress', 'Domicilio', { required: true, maxLength: 500 },
          'Calle, número, colonia, municipio o alcaldía, estado y código postal')}
        {field('privacyEmail', 'Correo para solicitudes', { type: 'email', required: true },
          'Aquí llegarán las solicitudes ARCO y de revocación del consentimiento')}
        {field('privacyPhone', 'Teléfono', { type: 'tel', inputMode: 'tel' }, 'Opcional, 10 dígitos')}
      </FormFrame>
    </form>
  );
}
