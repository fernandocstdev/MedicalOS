'use client';

import Link from 'next/link';
import { useActionState, type ReactNode } from 'react';
import { FormFrame } from '@/components/form-frame';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { ServiceFormState } from './actions';

type FieldName = 'name' | 'description' | 'durationMinutes' | 'price';

interface Props {
  action:      (prev: ServiceFormState, formData: FormData) => Promise<ServiceFormState>;
  initial:     Record<FieldName, string> & { providerIds: string[] };
  providers:   { id: string; name: string }[];
  submitLabel: string;
  cancelHref?: string;
  /** `outline` cuando la acción principal de la pantalla es otra */
  submitVariant?: 'default' | 'outline';
  /** Configuración inicial: regresar y saltar, junto al botón de guardar */
  nav?: ReactNode;
}

/** Nombre, duración, precio y médicos que ofrecen un servicio (alta y edición). */
export function ServiceForm({ action, initial, providers, submitLabel, cancelHref, submitVariant = 'default', nav }: Props) {
  const [state, formAction, pending] = useActionState<ServiceFormState, FormData>(action, {});
  const error = (name: string) => state.fieldErrors?.[name];
  const value = (name: FieldName) => state.values?.[name] ?? initial[name];
  const checked = new Set(state.values ? state.values.providerIds?.split(',').filter(Boolean) : initial.providerIds);

  const describe = (name: string) => ({
    'aria-invalid':     error(name) ? true : undefined,
    'aria-describedby': error(name) ? `${name}-error` : undefined,
  });

  return (
    <form action={formAction} key={JSON.stringify(state.values ?? {})} noValidate>
      <FormFrame nav={nav} errors={state.fieldErrors} actions={(
        <>
          {cancelHref && <Button asChild variant="outline"><Link href={cancelHref}>Cancelar</Link></Button>}
          <Button type="submit" variant={submitVariant} disabled={pending}>{pending ? 'Guardando…' : submitLabel}</Button>
        </>
      )}>
        {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
        {state.saved && <Alert role="status"><AlertDescription>Servicio actualizado.</AlertDescription></Alert>}

        <Field data-invalid={error('name') ? true : undefined}>
          <FieldLabel htmlFor="name">Nombre</FieldLabel>
          <Input id="name" name="name" required maxLength={100} defaultValue={value('name')}
            placeholder="Consulta de primera vez, Limpieza dental…" {...describe('name')} />
          {error('name') && <FieldError id="name-error">{error('name')}</FieldError>}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field data-invalid={error('durationMinutes') ? true : undefined}>
            <FieldLabel htmlFor="durationMinutes">Duración (minutos)</FieldLabel>
            <Input id="durationMinutes" name="durationMinutes" type="number" inputMode="numeric" min={5} max={240} step={5}
              required defaultValue={value('durationMinutes')} {...describe('durationMinutes')} />
            {error('durationMinutes')
              ? <FieldError id="durationMinutes-error">{error('durationMinutes')}</FieldError>
              : <FieldDescription>De 5 en 5, hasta 240. La cita dura esto al agendarla con el servicio.</FieldDescription>}
          </Field>
          <Field data-invalid={error('price') ? true : undefined}>
            <FieldLabel htmlFor="price">Precio (MXN)</FieldLabel>
            <Input id="price" name="price" inputMode="decimal" required defaultValue={value('price')}
              placeholder="600.00" {...describe('price')} />
            {error('price') ? <FieldError id="price-error">{error('price')}</FieldError> : <FieldDescription>Lo que paga el paciente</FieldDescription>}
          </Field>
        </div>

        <Field data-invalid={error('description') ? true : undefined}>
          <FieldLabel htmlFor="description">Descripción</FieldLabel>
          <Textarea id="description" name="description" maxLength={300} rows={2} defaultValue={value('description')} {...describe('description')} />
          {error('description') ? <FieldError id="description-error">{error('description')}</FieldError> : <FieldDescription>Opcional</FieldDescription>}
        </Field>

        <fieldset className="flex flex-col gap-3" aria-describedby={error('providerIds') ? 'providerIds-error' : 'providerIds-hint'}>
          <legend className="mb-1 text-sm font-medium">Médicos que lo ofrecen</legend>
          {providers.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aún no hay médicos registrados.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {providers.map((provider) => (
                <Field key={provider.id} orientation="horizontal">
                  <Checkbox id={`provider-${provider.id}`} name="providerIds" value={provider.id} defaultChecked={checked.has(provider.id)} />
                  <FieldLabel htmlFor={`provider-${provider.id}`} className="font-normal">{provider.name}</FieldLabel>
                </Field>
              ))}
            </div>
          )}
          {error('providerIds')
            ? <FieldError id="providerIds-error">{error('providerIds')}</FieldError>
            : <FieldDescription id="providerIds-hint">Al agendar con un médico solo aparecen sus servicios.</FieldDescription>}
        </fieldset>
      </FormFrame>
    </form>
  );
}
