'use client';

import { useClerk } from '@clerk/nextjs';
import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react';
import { suggestTenantSlug } from '@medicalos/types';
import { StepActions } from '@/components/onboarding-shell';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { SlugAvailability } from '@/lib/account';
import { checkSlug, registerClinic, type SignupFormState } from './actions';

interface Props {
  initial:            { firstName: string; lastName: string };
  accessCodeRequired: boolean;
  /** Dominio de los portales, para mostrar `sonrisa.medicalos.mx` */
  portalHost:         string;
  /** Regresar, junto al botón de crear */
  nav:                ReactNode;
}

const SLUG_HINTS: Record<NonNullable<SlugAvailability['reason']>, string> = {
  TAKEN:    'Ya está ocupado; elige otro.',
  RESERVED: 'Está reservado; elige otro.',
};

/** Alta de una clínica: nombre, subdominio, datos de quien la administra y, en piloto, el código. */
export function SignupForm({ initial, accessCodeRequired, portalHost, nav }: Props) {
  const [state, formAction, pending] = useActionState<SignupFormState, FormData>(registerClinic, {});
  const { setActive } = useClerk();
  const [clinicName, setClinicName] = useState(state.values?.clinicName ?? '');
  const [slug, setSlug]             = useState(state.values?.slug ?? '');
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
      : <FieldDescription id="slug-hint">
          Será la dirección de tu clínica: <strong>{slug || 'tu-clinica'}.{portalHost}</strong>
          {availability?.available && ' · Disponible'}
        </FieldDescription>;
  const slugInvalid = Boolean(error('slug')) || availability?.available === false;

  return (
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
        <FieldLabel htmlFor="slug">Subdominio</FieldLabel>
        <Input id="slug" name="slug" required minLength={3} maxLength={30} autoComplete="off" autoCapitalize="none"
          spellCheck={false} value={slug}
          onChange={(event) => { slugEdited.current = true; setSlug(event.target.value.toLowerCase()); }}
          aria-invalid={slugInvalid ? true : undefined} aria-describedby={slugInvalid ? 'slug-error' : 'slug-hint'} />
        {slugMessage}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        {(['firstName', 'lastName'] as const).map((name) => (
          <Field key={name} data-invalid={error(name) ? true : undefined}>
            <FieldLabel htmlFor={name}>{name === 'firstName' ? 'Tu nombre' : 'Tus apellidos'}</FieldLabel>
            <Input id={name} name={name} required maxLength={100} defaultValue={value(name, initial[name])}
              autoComplete={name === 'firstName' ? 'given-name' : 'family-name'}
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

      <StepActions nav={nav}>
        <Button type="submit" disabled={busy}>
          {opening ? 'Abriendo tu clínica…' : pending ? 'Creando tu clínica…' : 'Crear clínica'}
        </Button>
      </StepActions>
    </form>
  );
}
