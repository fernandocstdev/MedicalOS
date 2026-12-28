'use client';

import { TriangleAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useState, type ReactNode } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { formatDate, formatPhone, formatRecordNumber, MARITAL_STATUS_LABELS, patientFormValues, type MaritalStatus, type Patient } from '@/lib/patients';
import { UPLOAD_FAILED } from '@/lib/files';
import type { PatientFormState } from './actions';
import { PhotoField } from './photo-field';
import { uploadPhoto } from './photo-upload';

interface Props {
  action:     (prev: PatientFormState, formData: FormData) => Promise<PatientFormState>;
  patient?:   Patient;
  cancelHref: string;
}

export function PatientForm({ action, patient, cancelHref }: Props) {
  const router = useRouter();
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

  return (
    // key: remonta los campos con los valores devueltos tras un error del servidor
    <form action={formAction} key={JSON.stringify([state.values, state.duplicates?.map(({ id }) => id)])} noValidate>
      {/* Enter usa el primer botón de envío: que no sea el de registrar pese al parecido */}
      {state.duplicates && <button type="submit" hidden tabIndex={-1} aria-hidden />}
      <Card>
        <CardContent className="flex flex-col gap-6">
          {state.formError && (
            <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>
          )}

          {isNew && <PhotoField photo={photo} onChange={setPhoto} disabled={pending} />}

          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
            {field('firstName', 'Nombre(s)', <Input {...controlProps('firstName')} required maxLength={100} autoComplete="off" />)}
            {field('lastName', 'Apellidos', <Input {...controlProps('lastName')} required maxLength={100} autoComplete="off" />)}
            {field('dateOfBirth', 'Fecha de nacimiento', <Input {...controlProps('dateOfBirth')} type="date" required />)}
            {field('sex', 'Sexo', (
              <NativeSelect {...controlProps('sex')} required className="w-full">
                <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
                <NativeSelectOption value="FEMALE">Femenino</NativeSelectOption>
                <NativeSelectOption value="MALE">Masculino</NativeSelectOption>
                <NativeSelectOption value="OTHER">Otro</NativeSelectOption>
              </NativeSelect>
            ))}
            {field('phone', 'Teléfono', <Input {...controlProps('phone')} type="tel" required inputMode="tel" />, '10 dígitos')}
            {field('email', 'Correo', <Input {...controlProps('email')} type="email" />, 'Opcional')}
            {field('curp', 'CURP', <Input {...controlProps('curp')} maxLength={18} className="uppercase" />, 'Opcional, 18 caracteres')}
            {field('maritalStatus', 'Estado civil', (
              <NativeSelect {...controlProps('maritalStatus')} className="w-full">
                <NativeSelectOption value="">Sin especificar</NativeSelectOption>
                {(Object.keys(MARITAL_STATUS_LABELS) as MaritalStatus[]).map((status) => (
                  <NativeSelectOption key={status} value={status}>{MARITAL_STATUS_LABELS[status]}</NativeSelectOption>
                ))}
              </NativeSelect>
            ))}
            {field('occupation', 'Ocupación', <Input {...controlProps('occupation')} maxLength={100} />, 'Opcional')}
            <div className="sm:col-span-2">
              {field('address', 'Domicilio', <Input {...controlProps('address')} maxLength={300} autoComplete="off" />,
                'Opcional. Calle, número, colonia, municipio y estado')}
            </div>
          </div>

          <fieldset className="flex flex-col gap-4">
            <legend className="mb-3 text-sm font-medium">Contacto de emergencia <span className="font-normal text-muted-foreground">(opcional)</span></legend>
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-3">
              {field('emergencyContactName', 'Nombre', <Input {...controlProps('emergencyContactName')} maxLength={200} autoComplete="off" />)}
              {field('emergencyContactRelationship', 'Parentesco', <Input {...controlProps('emergencyContactRelationship')} maxLength={50} placeholder="Madre, esposo…" />)}
              {field('emergencyContactPhone', 'Teléfono', <Input {...controlProps('emergencyContactPhone')} type="tel" inputMode="tel" />)}
            </div>
          </fieldset>

          <Field orientation="horizontal">
            <Checkbox
              id="remindersOptOut" name="remindersOptOut"
              defaultChecked={state.values ? state.values.remindersOptOut === 'on' : Boolean(patient?.remindersOptOutAt)}
            />
            <div className="flex flex-col gap-1">
              <FieldLabel htmlFor="remindersOptOut" className="font-normal">No desea recibir recordatorios ni avisos</FieldLabel>
              <FieldDescription>
                Oposición del paciente (derecho ARCO). Sus citas se siguen agendando normalmente.
              </FieldDescription>
            </div>
          </Field>

          {isNew && (
            <Field orientation="horizontal" data-invalid={error('privacyConsent') ? true : undefined}>
              <Checkbox
                id="privacyConsent" name="privacyConsent" required
                // Si se avisó de parecidos, el consentimiento ya se había marcado
                defaultChecked={state.duplicates !== undefined || state.createdId !== undefined}
                aria-invalid={error('privacyConsent') ? true : undefined}
                aria-describedby={error('privacyConsent') ? 'privacyConsent-error' : undefined}
              />
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor="privacyConsent" className="font-normal">
                  <span>
                    El paciente recibió el{' '}
                    <Link href="/aviso-de-privacidad" target="_blank" className="text-primary underline">aviso de privacidad</Link>{' '}
                    y otorgó su consentimiento para el tratamiento de sus datos.
                  </span>
                </FieldLabel>
                {error('privacyConsent') && <FieldError id="privacyConsent-error">{error('privacyConsent')}</FieldError>}
              </div>
            </Field>
          )}

          {state.duplicates && (
            // Junto a los botones: es lo que se ve al terminar de capturar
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
        </CardContent>

        <CardFooter className="justify-end gap-2 border-t">
          <Button asChild variant="outline"><Link href={cancelHref}>Cancelar</Link></Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Guardando…' : isNew ? 'Registrar paciente' : 'Guardar cambios'}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
