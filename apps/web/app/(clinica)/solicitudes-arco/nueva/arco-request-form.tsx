'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { ARCO_REQUEST_TYPE_LABELS, type ArcoRequestTypeName } from '@medicalos/types';
import { PatientPicker } from '@/components/patient-picker';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { ARCO_TYPE_GUIDES } from '@/lib/arco';
import type { PatientSummary } from '@/lib/patients';
import { createArcoRequest, type ArcoFormState } from '../actions';

const TYPES = Object.keys(ARCO_REQUEST_TYPE_LABELS) as ArcoRequestTypeName[];

interface Props {
  today:          string;
  initialPatient: PatientSummary | null;
}

/** Registrar una solicitud ARCO recibida (por correo, por escrito o en recepción). */
export function ArcoRequestForm({ today, initialPatient }: Props) {
  const [state, formAction, pending] = useActionState<ArcoFormState, FormData>(createArcoRequest, {});
  const [patient, setPatient] = useState(initialPatient);
  const [type, setType]       = useState<ArcoRequestTypeName | ''>((state.values?.type as ArcoRequestTypeName) ?? '');
  const error = (name: string) => state.fieldErrors?.[name];

  return (
    <form action={formAction} noValidate>
      <Card>
        <CardContent className="flex flex-col gap-6">
          {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}

          <Field data-invalid={error('patientId') ? true : undefined}>
            <FieldLabel htmlFor="patient-search">Paciente (titular de los datos)</FieldLabel>
            <PatientPicker id="patient-search" name="patientId" value={patient} onChange={setPatient}
              invalid={Boolean(error('patientId'))} />
            {error('patientId') && <FieldError>{error('patientId')}</FieldError>}
          </Field>

          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
            <Field data-invalid={error('type') ? true : undefined}>
              <FieldLabel htmlFor="type">Derecho que ejerce</FieldLabel>
              {/* No controlado: al reiniciarse el formulario tras un error vuelve a lo enviado, no a la primera opción */}
              <NativeSelect id="type" name="type" defaultValue={state.values?.type ?? ''} className="w-full"
                aria-invalid={error('type') ? true : undefined}
                onChange={(event) => setType(event.target.value as ArcoRequestTypeName)}>
                <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
                {TYPES.map((item) => <NativeSelectOption key={item} value={item}>{ARCO_REQUEST_TYPE_LABELS[item]}</NativeSelectOption>)}
              </NativeSelect>
              {error('type') && <FieldError>{error('type')}</FieldError>}
            </Field>

            <Field data-invalid={error('receivedOn') ? true : undefined}>
              <FieldLabel htmlFor="receivedOn">Fecha de recepción</FieldLabel>
              <Input id="receivedOn" name="receivedOn" type="date" max={today}
                defaultValue={state.values?.receivedOn ?? today}
                aria-invalid={error('receivedOn') ? true : undefined} />
              {error('receivedOn')
                ? <FieldError>{error('receivedOn')}</FieldError>
                : <FieldDescription>El plazo de 20 días hábiles corre desde el día siguiente.</FieldDescription>}
            </Field>
          </div>

          {type && (
            <Alert>
              <AlertDescription>{ARCO_TYPE_GUIDES[type]}</AlertDescription>
            </Alert>
          )}

          <Field data-invalid={error('description') ? true : undefined}>
            <FieldLabel htmlFor="description">¿Qué solicita?</FieldLabel>
            <Textarea id="description" name="description" maxLength={2000} rows={4}
              defaultValue={state.values?.description}
              placeholder="Ej. Pide copia de sus datos personales por correo."
              aria-invalid={error('description') ? true : undefined} />
            {error('description') && <FieldError>{error('description')}</FieldError>}
          </Field>
        </CardContent>

        <CardFooter className="justify-end gap-2 border-t">
          <Button asChild variant="outline"><Link href="/solicitudes-arco">Cancelar</Link></Button>
          <Button type="submit" disabled={pending}>{pending ? 'Registrando…' : 'Registrar solicitud'}</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
