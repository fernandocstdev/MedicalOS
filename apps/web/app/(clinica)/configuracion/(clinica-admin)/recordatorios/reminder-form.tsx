'use client';

import { useActionState } from 'react';
import { REMINDER_HOURS_OPTIONS } from '@medicalos/types';
import { FormFrame } from '@/components/form-frame';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { ReminderSettings } from '@/lib/reminders';
import { saveReminders, type ReminderFormState } from './actions';

export function ReminderForm({ settings }: { settings: ReminderSettings }) {
  const [state, action, pending] = useActionState<ReminderFormState, FormData>(saveReminders, {});
  const { enabled, hoursBefore } = state.values ?? settings;

  return (
    <form action={action} key={JSON.stringify(state.values ?? {})}>
      <FormFrame actions={<Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar'}</Button>}>
        {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
        {state.saved && (
          <Alert role="status">
            <AlertDescription>{enabled ? 'Recordatorios activados.' : 'Recordatorios desactivados.'}</AlertDescription>
          </Alert>
        )}
        <Field orientation="horizontal" className="items-start">
          {/* Sin servicio de correo se pueden apagar, pero no encender */}
          <Checkbox id="enabled" name="enabled" className="mt-0.5" defaultChecked={enabled} disabled={!settings.available && !enabled} />
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor="enabled" className="font-normal">Enviar recordatorios por correo</FieldLabel>
            <FieldDescription>
              Llegan a pacientes con correo registrado que no se hayan opuesto a recibirlos. Se envían de 8:00 a 21:00.
            </FieldDescription>
          </div>
        </Field>
        <Field className="max-w-xs">
          <FieldLabel htmlFor="hoursBefore">Anticipación</FieldLabel>
          <NativeSelect id="hoursBefore" name="hoursBefore" defaultValue={hoursBefore} className="w-full" aria-describedby="hoursBefore-hint">
            {REMINDER_HOURS_OPTIONS.map((hours) => (
              <NativeSelectOption key={hours} value={hours}>{hours} horas antes</NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldDescription id="hoursBefore-hint">Una cita agendada con menos anticipación no lleva recordatorio.</FieldDescription>
        </Field>
        <p className="text-sm text-muted-foreground">
          El correo incluye la fecha, la hora, el médico y el lugar. Nunca el motivo, el servicio ni la especialidad. Si la
          sucursal tiene teléfono, también lo lleva para cambiar o cancelar la cita.
        </p>
      </FormFrame>
    </form>
  );
}
