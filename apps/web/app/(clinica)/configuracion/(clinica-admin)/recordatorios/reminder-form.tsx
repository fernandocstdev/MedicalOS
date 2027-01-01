'use client';

import { useState, useTransition } from 'react';
import { REMINDER_HOURS_OPTIONS } from '@medicalos/types';
import { SEGMENT, SEGMENTED } from '@/components/segmented';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Switch } from '@/components/ui/switch';
import type { ReminderSettings } from '@/lib/reminders';
import { cn } from '@/lib/utils';
import { saveReminders, type ReminderValues } from './actions';
import { ReminderTimeline } from './reminder-timeline';

const FACTS = [
  ['Quién lo recibe', 'Pacientes con correo que no se hayan opuesto a recibirlos'],
  ['Qué lleva',       'Fecha, hora, médico y lugar. También el teléfono de la sucursal, si tiene'],
  ['Qué nunca lleva', 'El motivo, el servicio ni la especialidad'],
];

/** Encender, apagar y con cuánta anticipación salen. Cada cambio se guarda al momento. */
export function ReminderForm({ settings }: { settings: ReminderSettings }) {
  const [values, setValues] = useState<ReminderValues>({ enabled: settings.enabled, hoursBefore: settings.hoursBefore });
  const [error, setError]   = useState<string>();
  const [status, setStatus] = useState('');
  const [pending, startTransition] = useTransition();

  // Se ve de inmediato; si no se pudo guardar, regresa a como estaba
  const save = (next: ReminderValues, done: string) => {
    if (pending) return;
    setValues(next);
    setError(undefined);
    setStatus('');
    startTransition(async () => {
      const result = await saveReminders(next);
      if (result.error) { setValues(values); setError(result.error); } else setStatus(done);
    });
  };

  return (
    <>
      <div className="divide-y rounded-xl bg-muted px-4">
        <div className="flex items-center justify-between gap-4 py-3.5">
          <div className="min-w-0">
            <p id="reminders-label" className="font-medium">Enviar recordatorios por correo</p>
            <p id="reminders-hint" className="text-muted-foreground">Un correo por cita, sin que tu equipo tenga que hacer nada.</p>
          </div>
          {/* Sin servicio de correo se pueden apagar, pero no encender */}
          <Switch checked={values.enabled} disabled={!settings.available && !values.enabled} aria-labelledby="reminders-label" aria-describedby="reminders-hint"
            onCheckedChange={(enabled) => save({ ...values, enabled }, enabled ? 'Recordatorios activados.' : 'Recordatorios desactivados.')} />
        </div>
        {values.enabled && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 py-3.5">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-medium">Anticipación</p>
              <p className="text-muted-foreground">Una cita agendada con menos anticipación no lleva recordatorio.</p>
            </div>
            <fieldset className={cn(SEGMENTED, 'bg-foreground/7')}>
              <legend className="sr-only">Anticipación</legend>
              {REMINDER_HOURS_OPTIONS.map((hours) => (
                <label key={hours} className={SEGMENT}>
                  <input type="radio" name="hoursBefore" value={hours} checked={values.hoursBefore === hours} className="sr-only"
                    onChange={() => save({ ...values, hoursBefore: hours }, `Se enviarán ${hours} horas antes.`)} />
                  {hours} horas
                </label>
              ))}
            </fieldset>
          </div>
        )}
      </div>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <p role="status" className="sr-only">{status}</p>

      {values.enabled ? (
        <>
          <ReminderTimeline hoursBefore={values.hoursBefore} />
          <dl className="divide-y border-y">
            {FACTS.map(([label, value]) => (
              <div key={label} className="flex flex-wrap gap-x-5 gap-y-0.5 py-2.75">
                <dt className="basis-32 text-muted-foreground">{label}</dt>
                <dd className="min-w-0 flex-1 basis-64">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="rounded-2xl border px-5 py-7 text-center text-balance text-muted-foreground">
          Los recordatorios están apagados. Tus pacientes no reciben ningún correo antes de su cita.
        </p>
      )}
    </>
  );
}
