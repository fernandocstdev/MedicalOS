'use client';

import { TriangleAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { formatDate, formatPhone, formatRecordNumber, MARITAL_STATUS_LABELS, patientFormValues, SEX_LABELS, type MaritalStatus, type Patient, type Sex } from '@/lib/patients';
import { UPLOAD_FAILED } from '@/lib/files';
import type { PatientFormState } from './actions';
import { PhotoField } from './photo-field';
import { uploadPhoto } from './photo-upload';

interface Props {
  title:      string;
  /** Aviso que se ve antes de capturar */
  notice?:    ReactNode;
  action:     (prev: PatientFormState, formData: FormData) => Promise<PatientFormState>;
  patient?:   Patient;
  cancelHref: string;
}

export function PatientForm({ title, notice, action, patient, cancelHref }: Props) {
  const router = useRouter();
  const form   = useRef<HTMLFormElement>(null);
  const alerts = useRef<HTMLDivElement>(null);
  // Fuera del formulario, que se remonta tras un error: la fotografía elegida no se pierde
  const [photo, setPhoto] = useState<Blob | null>(null);

  // La fotografía se sube cuando el paciente ya existe; si falla, el registro queda hecho
  const submit = async (prev: PatientFormState, formData: FormData): Promise<PatientFormState> => {
    if (photo) formData.set('withPhoto', 'on');
    const result = await action(prev, formData);
    if (!photo || !result.createdId) return result;
    const { error: photoError } = await uploadPhoto(result.createdId, photo).catch(() => ({ error: UPLOAD_FAILED }));
    if (!photoError) router.push(`/pacientes/${result.createdId}`);
    return { ...result, photoError };
  };

  const [state, formAction, submitting] = useActionState(submit, {});
  // El botón está arriba: si algo falló, se lleva la vista hasta ahí
  useEffect(() => {
    if (state.formError || state.duplicates) alerts.current?.scrollIntoView({ block: 'start' });
    else if (state.fieldErrors) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();
  }, [state]);

  const isNew = !patient;
  // Ya registrado, mientras abre la ficha: que no se pueda enviar otra vez
  const pending = submitting || state.createdId !== undefined;
  const initial = patient ? patientFormValues(patient) : {};
  const value = (field: string) => state.values?.[field] ?? initial[field] ?? '';
  const error = (field: string) => state.fieldErrors?.[field];

  const controlProps = (name: string) => ({
    id: name, name, defaultValue: value(name),
    'aria-invalid': error(name) ? true : undefined,
    'aria-describedby': error(name) ? `${name}-error` : undefined,
  });

  const field = (name: string, label: string, control: ReactNode, hint?: string) => (
    <Field data-invalid={error(name) ? true : undefined}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      {control}
      {error(name)
        ? <FieldError id={`${name}-error`}>{error(name)}</FieldError>
        : hint && <FieldDescription>{hint}</FieldDescription>}
    </Field>
  );

  if (state.createdId && state.photoError) {
    return (
      <Alert>
        <TriangleAlertIcon aria-hidden strokeWidth={1.75} className="text-warning!" />
        <AlertTitle>El paciente quedó registrado, pero sin su fotografía</AlertTitle>
        <AlertDescription>
          <p className="mb-3">{state.photoError} Puedes agregarla desde su ficha.</p>
          <Button asChild size="sm"><Link href={`/pacientes/${state.createdId}`}>Abrir la ficha</Link></Button>
        </AlertDescription>
      </Alert>
    );
  }

  const section = (title: string, description: string, children: ReactNode) => (
    <fieldset className="grid min-w-0 gap-x-8 gap-y-4 border-t py-6 md:grid-cols-[15.5rem_minmax(0,42.5rem)]">
      <div>
        <legend className="contents"><span className="font-semibold">{title}</span></legend>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="grid min-w-0 content-start gap-x-3.5 gap-y-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );

  return (
    // key: remonta los campos con los valores devueltos tras un error del servidor
    <form ref={form} action={formAction} key={JSON.stringify([state.values, state.duplicates?.map(({ id }) => id)])} noValidate className="text-sm">
      {/* Enter usa el primer botón de envío: que no sea el de registrar pese al parecido */}
      {state.duplicates && <button type="submit" hidden tabIndex={-1} aria-hidden />}

      {/* Fijo arriba: en el celular se guarda sin tener que regresar */}
      <header className="sticky top-0 z-10 -mx-4 -mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-t-2xl bg-panel px-4 py-4 sm:-mx-6 sm:px-6 md:-mx-8 md:-mt-7 md:px-8 md:pt-7 md:pb-5">
        <h1 className="min-w-0 text-2xl font-semibold tracking-[-0.02em] text-balance wrap-anywhere">{title}</h1>
        <div className="flex gap-2">
          <Button asChild variant="outline"><Link href={cancelHref}>Cancelar</Link></Button>
          <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : isNew ? 'Guardar paciente' : 'Guardar cambios'}</Button>
        </div>
      </header>

      {(state.formError || state.duplicates || notice) && (
        <div ref={alerts} className="flex scroll-mt-32 flex-col gap-3 pb-6">
          {notice}
          {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
          {state.duplicates && (
            <Alert>
              <TriangleAlertIcon aria-hidden strokeWidth={1.75} className="text-warning!" />
              <AlertTitle>{state.duplicates.length === 1 ? 'Ya hay un paciente parecido' : 'Ya hay pacientes parecidos'}</AlertTitle>
              <AlertDescription>
                <p>Revisa si es la misma persona antes de abrir otro expediente.</p>
                <ul className="mb-3 flex flex-col gap-1">
                  {state.duplicates.map((item) => (
                    <li key={item.id} className="tabular-nums">
                      <Link href={`/pacientes/${item.id}`} target="_blank" className="font-medium text-foreground">{item.firstName} {item.lastName}</Link>
                      {' '}· {formatRecordNumber(item.recordNumber)} · nació el {formatDate(item.dateOfBirth)} · {formatPhone(item.phone)}
                    </li>
                  ))}
                </ul>
                <Button type="submit" variant="outline" size="sm" disabled={pending} name="ignoreDuplicates"
                  value={[...(state.ignored ?? []), ...state.duplicates.map(({ id }) => id)].join(',')}>
                  No es la misma persona, registrar
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </div>
      )}

      {section('Datos personales', 'Como aparecen en su identificación.', <>
        {isNew && <div className="sm:col-span-2"><PhotoField photo={photo} onChange={setPhoto} disabled={pending} /></div>}
        {field('firstName', 'Nombre', <Input {...controlProps('firstName')} required maxLength={100} autoComplete="off" />)}
        {field('lastName', 'Apellidos', <Input {...controlProps('lastName')} required maxLength={100} autoComplete="off" />)}
        {field('dateOfBirth', 'Fecha de nacimiento', <Input {...controlProps('dateOfBirth')} type="date" required />)}
        {field('sex', 'Sexo', (
          <NativeSelect {...controlProps('sex')} required className="w-full">
            <NativeSelectOption value="" disabled>Elegir</NativeSelectOption>
            {(Object.keys(SEX_LABELS) as Sex[]).map((sex) => <NativeSelectOption key={sex} value={sex}>{SEX_LABELS[sex]}</NativeSelectOption>)}
          </NativeSelect>
        ))}
        {field('curp', 'CURP (opcional)', <Input {...controlProps('curp')} maxLength={18} placeholder="18 caracteres" autoComplete="off" className="uppercase placeholder:normal-case" />)}
        {field('occupation', 'Ocupación (opcional)', <Input {...controlProps('occupation')} maxLength={100} />)}
        {field('maritalStatus', 'Estado civil (opcional)', (
          <NativeSelect {...controlProps('maritalStatus')} className="w-full">
            <NativeSelectOption value="">Sin especificar</NativeSelectOption>
            {(Object.keys(MARITAL_STATUS_LABELS) as MaritalStatus[]).map((status) => (
              <NativeSelectOption key={status} value={status}>{MARITAL_STATUS_LABELS[status]}</NativeSelectOption>
            ))}
          </NativeSelect>
        ))}
      </>)}

      {section('Contacto', 'El correo se usa para los recordatorios de cita.', <>
        {field('phone', 'Teléfono', <Input {...controlProps('phone')} type="tel" required inputMode="tel" placeholder="10 dígitos" autoComplete="off" />)}
        {field('email', 'Correo (opcional)', <Input {...controlProps('email')} type="email" placeholder="nombre@ejemplo.com" autoComplete="off" />)}
        <div className="sm:col-span-2">
          {field('address', 'Domicilio (opcional)', <Input {...controlProps('address')} maxLength={300} placeholder="Calle, número, colonia, municipio y estado" autoComplete="off" />)}
        </div>
      </>)}

      {section('Contacto de emergencia', 'A quién llamar si hace falta. Opcional.', <>
        {field('emergencyContactName', 'Nombre completo', <Input {...controlProps('emergencyContactName')} maxLength={200} autoComplete="off" />)}
        {field('emergencyContactRelationship', 'Parentesco', <Input {...controlProps('emergencyContactRelationship')} maxLength={50} placeholder="Madre, esposo…" autoComplete="off" />)}
        {field('emergencyContactPhone', 'Teléfono de emergencia', <Input {...controlProps('emergencyContactPhone')} type="tel" inputMode="tel" placeholder="10 dígitos" autoComplete="off" />)}
      </>)}

      {section('Privacidad', 'Queda registrado con fecha y hora.', (
        <div className="flex flex-col gap-4 sm:col-span-2">
          {isNew && (
            <Field orientation="horizontal" data-invalid={error('privacyConsent') ? true : undefined}>
              <Checkbox
                id="privacyConsent" name="privacyConsent" required
                // Si se avisó de parecidos, el consentimiento ya se había marcado
                defaultChecked={state.duplicates !== undefined || state.createdId !== undefined}
                aria-invalid={error('privacyConsent') ? true : undefined}
                aria-describedby={error('privacyConsent') ? 'privacyConsent-error' : 'privacyConsent-hint'}
              />
              <div className="flex flex-col gap-0.5">
                <FieldLabel htmlFor="privacyConsent" className="text-foreground">
                  <span>Aceptó el <Link href="/aviso-de-privacidad" target="_blank" className="link">aviso de privacidad</Link></span>
                </FieldLabel>
                <FieldDescription id="privacyConsent-hint">Lo recibió y dio su consentimiento para el tratamiento de sus datos. Necesario para guardar su expediente.</FieldDescription>
                {error('privacyConsent') && <FieldError id="privacyConsent-error">{error('privacyConsent')}</FieldError>}
              </div>
            </Field>
          )}
          <Field orientation="horizontal">
            <Checkbox
              id="remindersOptOut" name="remindersOptOut" aria-describedby="remindersOptOut-hint"
              defaultChecked={state.values ? state.values.remindersOptOut === 'on' : Boolean(patient?.remindersOptOutAt)}
            />
            <div className="flex flex-col gap-0.5">
              <FieldLabel htmlFor="remindersOptOut" className="text-foreground">No desea recibir recordatorios ni avisos</FieldLabel>
              <FieldDescription id="remindersOptOut-hint">No se le enviarán correos. Sus citas se agendan igual.</FieldDescription>
            </div>
          </Field>
        </div>
      ))}
    </form>
  );
}
