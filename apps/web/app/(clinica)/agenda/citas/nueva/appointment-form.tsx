'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { PatientPicker } from '@/components/patient-picker';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { formatTime, type Availability } from '@/lib/agenda';
import { placeKey, placeLabel, type Branch } from '@/lib/branches';
import { formatDuration, formatPrice, servicesOf, type Service } from '@/lib/services';
import type { PatientSummary } from '@/lib/patients';
import { createAppointment, loadSlots, type AppointmentFormState } from '../actions';

interface Props {
  providers:      { id: string; name: string; defaultDuration: number }[];
  /** Servicios activos; se muestran los del médico elegido */
  services:       Service[];
  timeZone:       string;
  today:          string;
  initial:        { providerId: string; date: string; startsAt: string };
  initialSlots:   Availability['slots'];
  initialPatient: PatientSummary | null;
  /** Sucursales, si la clínica usa varias o tiene consultorios: los horarios se agrupan por lugar */
  branches:       Branch[] | null;
}

/** Agendar: médico → servicio (opcional) → fecha → horario libre → paciente → motivo. */
export function AppointmentForm({ providers, services, timeZone, today, initial, initialSlots, initialPatient, branches }: Props) {
  const [state, formAction, pending] = useActionState<AppointmentFormState, FormData>(createAppointment, {});
  const [providerId, setProviderId] = useState(initial.providerId);
  const [serviceId, setServiceId]   = useState('');
  const [date, setDate]             = useState(initial.date);
  const [slots, setSlots]           = useState(initialSlots);
  const [startsAt, setStartsAt]     = useState(initial.startsAt);
  const [loadingSlots, startLoadingSlots] = useTransition();

  const [patient, setPatient] = useState(initialPatient);

  /** Recarga los espacios; el horario elegido se conserva si sigue libre (p. ej., al cambiar de servicio). */
  const refreshSlots = (nextProvider: string, nextDate: string, nextService: string) => {
    if (!nextProvider || !nextDate) { setSlots([]); setStartsAt(''); return; }
    startLoadingSlots(async () => {
      const next = await loadSlots(nextProvider, nextDate, nextService);
      setSlots(next);
      setStartsAt((current) => (next.some((slot) => slot.startsAt === current) ? current : ''));
    });
  };

  // Si el horario elegido dejó de estar libre al guardar, se recargan los espacios del día
  useEffect(() => {
    if (state.staleSlots) refreshSlots(providerId, date, serviceId);
  }, [state]); // solo al recibir una respuesta nueva del servidor

  const provider = providers.find((item) => item.id === providerId);
  const offered  = providerId ? servicesOf(services, providerId) : [];
  const selected = offered.find((service) => service.id === serviceId);

  const error = (name: string) => state.fieldErrors?.[name];

  // Horarios por lugar (sucursal y consultorio del turno), en el orden en que aparecen en el día
  const groups = new Map<string, Availability['slots']>();
  for (const slot of slots) groups.set(placeKey(slot), [...(groups.get(placeKey(slot)) ?? []), slot]);

  return (
    <form action={formAction} noValidate>
      <input type="hidden" name="providerId" value={providerId} />
      <input type="hidden" name="serviceId" value={serviceId} />
      <input type="hidden" name="startsAt" value={startsAt} />

      <Card>
        <CardContent className="flex flex-col gap-6">
          {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}

          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
            <Field data-invalid={error('providerId') ? true : undefined}>
              <FieldLabel htmlFor="provider">Médico</FieldLabel>
              <NativeSelect id="provider" value={providerId} className="w-full"
                onChange={(event) => {
                  // El servicio elegido puede no ofrecerlo el otro médico: se vuelve a la consulta estándar
                  setProviderId(event.target.value); setServiceId(''); refreshSlots(event.target.value, date, '');
                }}>
                <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
                {providers.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}</NativeSelectOption>)}
              </NativeSelect>
              {error('providerId') && <FieldError>{error('providerId')}</FieldError>}
            </Field>

            <Field>
              <FieldLabel htmlFor="date">Fecha</FieldLabel>
              <Input id="date" type="date" value={date} min={today}
                onChange={(event) => { setDate(event.target.value); refreshSlots(providerId, event.target.value, serviceId); }} />
            </Field>
          </div>

          {offered.length > 0 && (
            <Field data-invalid={error('serviceId') ? true : undefined}>
              <FieldLabel htmlFor="service">Servicio</FieldLabel>
              <NativeSelect id="service" value={serviceId} className="w-full"
                aria-invalid={error('serviceId') ? true : undefined}
                onChange={(event) => { setServiceId(event.target.value); refreshSlots(providerId, date, event.target.value); }}>
                <NativeSelectOption value="">Consulta estándar · {formatDuration(provider?.defaultDuration ?? 30)}</NativeSelectOption>
                {offered.map((service) => (
                  <NativeSelectOption key={service.id} value={service.id}>
                    {service.name} · {formatDuration(service.durationMinutes)} · {formatPrice(service.price)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {error('serviceId')
                ? <FieldError>{error('serviceId')}</FieldError>
                : <FieldDescription>{selected?.description ?? 'Opcional. La cita dura lo que dura el servicio.'}</FieldDescription>}
            </Field>
          )}

          <Field data-invalid={error('startsAt') ? true : undefined}>
            <FieldLabel id="slots-label">Horario</FieldLabel>
            {loadingSlots ? (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" aria-busy>
                {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-9 animate-pulse rounded-full bg-muted" />)}
              </div>
            ) : slots.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {providerId ? 'No hay espacios libres ese día. Prueba con otra fecha.' : 'Elige un médico para ver sus horarios.'}
              </p>
            ) : (
              <div role="radiogroup" aria-labelledby="slots-label" className="flex flex-col gap-3">
                {[...groups.entries()].map(([key, group]) => (
                  <div key={key} className="flex flex-col gap-2">
                    {branches && <span className="text-sm text-muted-foreground">{placeLabel(branches, group[0])}</span>}
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                      {group.map((slot) => {
                        const selected = slot.startsAt === startsAt;
                        return (
                          <button key={slot.startsAt} type="button" role="radio" aria-checked={selected}
                            onClick={() => setStartsAt(slot.startsAt)}
                            className={selected
                              ? 'h-9 rounded-full bg-primary text-sm font-medium text-primary-foreground tabular-nums'
                              : 'h-9 rounded-full border bg-card text-sm tabular-nums transition-colors hover:bg-muted'}>
                            {formatTime(slot.startsAt, timeZone)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {error('startsAt') && <FieldError>{error('startsAt')}</FieldError>}
          </Field>

          <Field data-invalid={error('patientId') ? true : undefined}>
            <FieldLabel htmlFor="patient-search">Paciente</FieldLabel>
            <PatientPicker id="patient-search" name="patientId" value={patient} onChange={setPatient}
              invalid={Boolean(error('patientId'))} />
            {error('patientId') && <FieldError>{error('patientId')}</FieldError>}
          </Field>

          <Field data-invalid={error('reason') ? true : undefined}>
            <FieldLabel htmlFor="reason">Motivo de la consulta</FieldLabel>
            <Input id="reason" name="reason" maxLength={500} placeholder="Revisión, primera vez, seguimiento…" />
            {error('reason') ? <FieldError>{error('reason')}</FieldError> : <FieldDescription>Opcional</FieldDescription>}
          </Field>
        </CardContent>

        <CardFooter className="justify-end gap-2 border-t">
          <Button asChild variant="outline"><Link href="/agenda">Cancelar</Link></Button>
          <Button type="submit" disabled={pending || loadingSlots || !startsAt || !patient}>{pending ? 'Agendando…' : 'Agendar cita'}</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
