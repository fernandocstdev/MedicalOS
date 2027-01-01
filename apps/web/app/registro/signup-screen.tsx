'use client';

import { SignOutButton, useClerk } from '@clerk/nextjs';
import { CheckIcon, LogOutIcon } from 'lucide-react';
import { useActionState, useEffect, useRef, useState } from 'react';
import { suggestTenantSlug } from '@medicalos/types';
import { AuthHeading, AuthShell } from '@/components/auth-shell';
import { ClinicPreview } from '@/components/clinic-preview';
import { StepActions, StepNav } from '@/components/step-actions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { SlugAvailability } from '@/lib/account';
import { checkSlug, registerClinic, type SignupFormState } from './actions';

interface Props {
  initial:            { firstName: string; lastName: string };
  trialDays:          number;
  accessCodeRequired: boolean;
  /** Dominio de los portales, para mostrar `sonrisa.medicalos.mx` */
  portalHost:         string;
  /** Ya tiene otras: puede regresar a la lista */
  hasClinics:         boolean;
}

const SLUG_HINTS: Record<NonNullable<SlugAvailability['reason']>, string> = {
  TAKEN:    'Ya está ocupada; elige otra.',
  RESERVED: 'Está reservada; elige otra.',
};

/**
 * Alta de una clínica: nombre, dirección, datos de quien la administra y, en piloto, el código. A un lado, la clínica se
 * va armando con lo que se escribe.
 */
export function SignupScreen({ initial, trialDays, accessCodeRequired, portalHost, hasClinics }: Props) {
  const [state, formAction, pending] = useActionState<SignupFormState, FormData>(registerClinic, {});
  const { setActive } = useClerk();
  const [clinicName, setClinicName] = useState(state.values?.clinicName ?? '');
  const [slug, setSlug]             = useState(state.values?.slug ?? '');
  const [firstName, setFirstName]   = useState(initial.firstName);
  const slugEdited                  = useRef(Boolean(state.values?.slug));
  const [availability, setAvailability] = useState<SlugAvailability | null>(null);
  const [opening, setOpening]       = useState(false);

  // Clínica creada: activar su organización en la sesión y abrir su portal
  useEffect(() => {
    const created = state.created;
    if (!created) return;
    setOpening(true);
    setActive({ organization: created.organizationId })
      .catch(() => undefined)
      .finally(() => window.location.assign(created.url));
  }, [state.created, setActive]);

  // Revisa si el subdominio está libre medio segundo después de dejar de escribir
  useEffect(() => {
    setAvailability(null);
    if (slug.length < 3) return;
    const timer = setTimeout(() => {
      void checkSlug(slug).then((result) => setAvailability(result?.slug === slug.trim().toLowerCase() ? result : null));
    }, 500);
    return () => clearTimeout(timer);
  }, [slug]);

  const error = (name: string) => state.fieldErrors?.[name];
  const value = (name: string, fallback = '') => state.values?.[name] ?? fallback;
  const busy  = pending || opening;

  const slugMessage = error('slug')
    ? <FieldError id="slug-error">{error('slug')}</FieldError>
    : availability && !availability.available && availability.reason
      ? <FieldError id="slug-error">{SLUG_HINTS[availability.reason]}</FieldError>
      : (
        <FieldDescription id="slug-hint" role="status" className={availability?.available ? 'flex items-center gap-1 text-status-success' : undefined}>
          {availability?.available ? <><CheckIcon aria-hidden className="size-3.5" strokeWidth={2} />Disponible</> : 'La usarán tú y tu equipo para entrar'}
        </FieldDescription>
      );
  const slugInvalid = Boolean(error('slug')) || availability?.available === false;

  return (
    <AuthShell size="form"
      side={<ClinicPreview name={clinicName.trim() || 'Tu clínica'} host={`${slug || 'tu-clinica'}.${portalHost}`} firstName={firstName.trim()} />}
      action={<SignOutButton redirectUrl="/sign-in"><Button variant="ghost"><LogOutIcon aria-hidden strokeWidth={1.75} />Cerrar sesión</Button></SignOutButton>}>
      <AuthHeading title="Registra tu clínica" description={`${trialDays} días gratis, sin registrar una tarjeta. Quedarás como administrador.`} />
      <form action={formAction} noValidate className="flex flex-col gap-5">
        {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}

        <Field data-invalid={error('clinicName') ? true : undefined}>
          <FieldLabel htmlFor="clinicName">Nombre de la clínica</FieldLabel>
          <Input id="clinicName" name="clinicName" required maxLength={200} autoComplete="organization" value={clinicName}
            onChange={(event) => {
              setClinicName(event.target.value);
              if (!slugEdited.current) setSlug(suggestTenantSlug(event.target.value));
            }}
            aria-invalid={error('clinicName') ? true : undefined} aria-describedby={error('clinicName') ? 'clinicName-error' : undefined} />
          {error('clinicName') && <FieldError id="clinicName-error">{error('clinicName')}</FieldError>}
        </Field>

        <Field data-invalid={slugInvalid ? true : undefined}>
          <FieldLabel htmlFor="slug">Dirección de tu clínica</FieldLabel>
          <div className="relative">
            <Input id="slug" name="slug" required minLength={3} maxLength={30} autoComplete="off" autoCapitalize="none"
              spellCheck={false} value={slug}
              onChange={(event) => { slugEdited.current = true; setSlug(event.target.value.toLowerCase()); }}
              style={{ paddingRight: `${portalHost.length + 2}ch` }}
              aria-invalid={slugInvalid ? true : undefined} aria-describedby={slugInvalid ? 'slug-error slug-host' : 'slug-hint slug-host'} />
            <span id="slug-host" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted-foreground max-md:text-[16px]">.{portalHost}</span>
          </div>
          {slugMessage}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          {(['firstName', 'lastName'] as const).map((name) => (
            <Field key={name} data-invalid={error(name) ? true : undefined}>
              <FieldLabel htmlFor={name}>{name === 'firstName' ? 'Tu nombre' : 'Tus apellidos'}</FieldLabel>
              <Input id={name} name={name} required maxLength={100} autoComplete={name === 'firstName' ? 'given-name' : 'family-name'}
                {...(name === 'firstName'
                  ? { value: firstName, onChange: (event) => setFirstName(event.target.value) }
                  : { defaultValue: value(name, initial[name]) })}
                aria-invalid={error(name) ? true : undefined} aria-describedby={error(name) ? `${name}-error` : undefined} />
              {error(name) && <FieldError id={`${name}-error`}>{error(name)}</FieldError>}
            </Field>
          ))}
        </div>

        {accessCodeRequired && (
          <Field data-invalid={error('accessCode') ? true : undefined}>
            <FieldLabel htmlFor="accessCode">Código de acceso</FieldLabel>
            <Input id="accessCode" name="accessCode" required maxLength={100} autoComplete="off" defaultValue={value('accessCode')}
              aria-invalid={error('accessCode') ? true : undefined} aria-describedby={error('accessCode') ? 'accessCode-error' : 'accessCode-hint'} />
            {error('accessCode')
              ? <FieldError id="accessCode-error">{error('accessCode')}</FieldError>
              : <FieldDescription id="accessCode-hint">Por ahora el registro es por invitación. Usa el código que te compartimos.</FieldDescription>}
          </Field>
        )}

        <StepActions nav={hasClinics && <StepNav backHref="/cuenta" backLabel="Ver tus clínicas" />}>
          <Button type="submit" disabled={busy}>
            {opening ? 'Abriendo tu clínica…' : pending ? 'Creando tu clínica…' : 'Crear clínica'}
          </Button>
        </StepActions>
      </form>
    </AuthShell>
  );
}
