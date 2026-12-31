'use client';

import Link from 'next/link';
import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { PatientCard, PatientPicker } from '@/components/patient-picker';
import { Fact, Facts, Section } from '@/components/section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import {
  appointmentMinutes, capitalize, formatDay, formatTime, nextOpenDay, opensOn, shiftDate, withCurrentSlot, type Appointment, type Availability, type ProviderCalendar,
} from '@/lib/agenda';
import { placeKey, placeLabel, type Branch } from '@/lib/branches';
import { formatDuration, formatPrice, servicesOf, type Service } from '@/lib/services';
import type { PatientRef } from '@/lib/patients';
import { createAppointment, loadCalendar, loadSlots, updateAppointment, type AppointmentFormState } from '../actions';
import { DayCalendar } from './day-calendar';

interface Props {
  title:          string;
  /** Horario actual, al editar */
  description?:   string;
  providers:      { id: string; name: string; specialty: string; defaultDuration: number }[];
  /** Servicios activos; con médico elegido, se muestran los suyos */
  services:       Service[];
  timeZone:       string;
  today:          string;
  initial:        { providerId: string; date: string; startsAt: string; serviceId?: string };
  /** Cuándo consulta el médico inicial; `null` si no hay uno elegido */
  initialCalendar: ProviderCalendar | null;
  /** A dónde vuelve "Cancelar" */
  cancelHref:     string;
  initialSlots:   Availability['slots'];
  initialPatient: PatientRef | null;
  /** Sucursales, si la clínica usa varias o tiene consultorios: los horarios se agrupan por lugar */
  branches:       Branch[] | null;
  /** Cita que se edita; sin ella, se agenda una nueva */
  appointment?:   Appointment;
}

/**
 * Agendar o reprogramar, de borde a borde del panel (clinic-shell.tsx): quién y qué a la izquierda; día y horario a la derecha.
 * En pantallas angostas el calendario va en medio, para que el resumen y el botón queden al final.
 */
export function AppointmentForm({ title, description, providers, services, timeZone, today, initial, initialCalendar, initialSlots, initialPatient, branches, appointment, cancelHref }: Props) {
  const original = appointment && {
    providerId: appointment.provider.id, startsAt: appointment.startsAt, serviceId: appointment.service?.id ?? '', reason: appointment.reason ?? '',
  };
  const [state, send, pending] = useActionState<AppointmentFormState, FormData>(
    appointment && original ? updateAppointment.bind(null, appointment.id, original) : createAppointment, {},
  );
  const [providerId, setProviderId] = useState(initial.providerId);
  const [serviceId, setServiceId]   = useState(original?.serviceId ?? initial.serviceId ?? '');
  const [date, setDate]             = useState(initial.date);
  const [loaded, setLoaded]         = useState({ providerId: initial.providerId, calendar: initialCalendar });
  const [slots, setSlots]           = useState(initialSlots);
  const [startsAt, setStartsAt]     = useState(initial.startsAt);
  const [patient, setPatient]       = useState(initialPatient);
  const [reason, setReason]         = useState(original?.reason ?? '');
  const [loading, startLoading]     = useTransition();
  const form   = useRef<HTMLFormElement>(null);
  /** Solo cuenta lo último que se pidió: se puede cambiar de día antes de que lleguen los horarios */
  const latest = useRef(0);

  // Mientras llega el del otro médico no se apaga ningún día
  const calendar = loaded.providerId === providerId ? loaded.calendar : null;
  const slot  = slots.find((item) => item.startsAt === startsAt);
  const moved = appointment !== undefined && startsAt !== '' && startsAt !== appointment.startsAt;

  /** Recarga los espacios. El horario elegido se conserva si sigue libre, o si la misma hora está libre el otro día. */
  const refresh = (change: { providerId?: string; date?: string; serviceId?: string }) => {
    const target = { providerId, date, serviceId, ...change };
    const hour   = startsAt && formatTime(startsAt, timeZone);
    const request = ++latest.current;
    startLoading(async () => {
      const next = target.providerId === loaded.providerId ? loaded : { providerId: target.providerId, calendar: await loadCalendar(target.providerId) };
      const same = target.providerId === original?.providerId && target.serviceId === original.serviceId;
      const free = await loadSlots(target.providerId, target.date, target.serviceId, appointment && {
        id: appointment.id, ...(same ? { duration: appointmentMinutes(appointment) } : {}),
      });
      if (request !== latest.current) return;
      const found = appointment && same ? withCurrentSlot(free, appointment, target.date, timeZone) : free;
      setLoaded(next);
      setSlots(found);
      setStartsAt((found.find((item) => item.startsAt === startsAt) ?? found.find((item) => formatTime(item.startsAt, timeZone) === hour))?.startsAt ?? '');
    });
  };
  const pickDate = (next: string) => { setDate(next); refresh({ date: next }); };
  const pickService = (next: string) => { setServiceId(next); if (providerId) refresh({ serviceId: next }); };
  const pickProvider = (next: string) => {
    // Si el otro médico no ofrece el servicio elegido, se vuelve a la consulta estándar
    const kept = servicesOf(services, next).some(({ id }) => id === serviceId) ? serviceId : '';
    setProviderId(next); setServiceId(kept); refresh({ providerId: next, serviceId: kept });
  };

  // Al responder el servidor: al primer error y, si el horario dejó de estar libre, se recargan los del día
  useEffect(() => {
    if (state.staleSlots) refresh({});
    if (state.formError || state.fieldErrors) form.current?.querySelector<HTMLElement>('[aria-invalid=true], [data-form-error]')?.focus();
  }, [state]);

  const provider = providers.find((item) => item.id === providerId);
  const offered  = providerId ? servicesOf(services, providerId) : services;
  // El servicio de la cita se puede conservar aunque ya no se ofrezca
  const retired  = appointment?.service && providerId === appointment.provider.id && !offered.some(({ id }) => id === appointment.service?.id)
    ? appointment.service : null;
  const selected = offered.find((service) => service.id === serviceId) ?? (retired?.id === serviceId ? retired : undefined);
  const hint     = offered.find((service) => service.id === serviceId)?.description;
  // Primero el servicio: solo se ofrecen los médicos que lo dan
  const offering = !providerId && serviceId ? providers.filter(({ id }) => servicesOf(services, id).some((service) => service.id === serviceId)) : providers;

  const isOpen  = (day: string) => day === initial.date && Boolean(appointment) || (day >= today && (!calendar || opensOn(calendar, day, timeZone)));
  const nextDay = calendar && nextOpenDay(calendar, date < today ? today : shiftDate(date, 1), timeZone);
  const error   = (name: string) => state.fieldErrors?.[name];

  // Horarios por lugar (sucursal y consultorio del turno), en el orden en que aparecen en el día
  const groups = new Map<string, Availability['slots']>();
  for (const item of slots) groups.set(placeKey(item), [...(groups.get(placeKey(item)) ?? []), item]);
  const empty = <span className="text-muted-foreground">Sin elegir</span>;

  return (
    // Sin la prop `action`: React vaciaría los campos al responder el servidor, aunque hubiera un error
    <form ref={form} noValidate onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); startTransition(() => send(data)); }}
      className="-mx-4 -mt-5 -mb-8 grid min-w-0 grid-cols-1 overflow-clip rounded-t-2xl text-sm sm:-mx-6 md:-mx-8 md:-my-7 md:rounded-2xl xl:min-h-[calc(100svh-1.25rem)] xl:grid-cols-2 xl:grid-rows-[auto_1fr]">
      <input type="hidden" name="providerId" value={providerId} />
      <input type="hidden" name="serviceId" value={serviceId} />
      <input type="hidden" name="startsAt" value={startsAt} />

      <div className="flex min-w-0 flex-col gap-5.5 px-4 pt-5 pb-6 sm:px-6 md:px-8 md:pt-7 xl:pb-5.5">
        <header>
          <h1 className="text-xl font-semibold tracking-[-0.02em]">{title}</h1>
          {description && <p className="text-muted-foreground tabular-nums">{description}</p>}
        </header>
        {state.formError && <Alert variant="destructive" tabIndex={-1} data-form-error className="outline-none"><AlertDescription>{state.formError}</AlertDescription></Alert>}

        {appointment ? <PatientCard patient={initialPatient ?? appointment.patient} /> : (
          <Field data-invalid={error('patientId') ? true : undefined}>
            <FieldLabel htmlFor="patient-search" className={patient ? 'sr-only' : undefined}>Paciente</FieldLabel>
            <PatientPicker id="patient-search" name="patientId" value={patient} onChange={setPatient} invalid={Boolean(error('patientId'))} large />
            {error('patientId') && <FieldError>{error('patientId')}</FieldError>}
          </Field>
        )}

        {(offered.length > 0 || retired) && (
          <Field data-invalid={error('serviceId') ? true : undefined}>
            <FieldLabel htmlFor="service">Servicio</FieldLabel>
            <NativeSelect id="service" value={serviceId} className="w-full" aria-invalid={error('serviceId') ? true : undefined} onChange={(event) => pickService(event.target.value)}>
              <NativeSelectOption value="">Consulta estándar{provider && `, ${formatDuration(provider.defaultDuration)}`}</NativeSelectOption>
              {retired && <NativeSelectOption value={retired.id}>{retired.name}</NativeSelectOption>}
              {offered.map(({ id, name, durationMinutes }) => <NativeSelectOption key={id} value={id}>{name}, {formatDuration(durationMinutes)}</NativeSelectOption>)}
            </NativeSelect>
            {error('serviceId')
              ? <FieldError>{error('serviceId')}</FieldError>
              : hint && <FieldDescription className="wrap-anywhere">{hint}</FieldDescription>}
          </Field>
        )}

        <Field data-invalid={error('providerId') ? true : undefined}>
          <FieldLabel htmlFor="provider">Médico</FieldLabel>
          <NativeSelect id="provider" value={providerId} className="w-full" aria-invalid={error('providerId') ? true : undefined} onChange={(event) => pickProvider(event.target.value)}>
            <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
            {offering.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}, {item.specialty}</NativeSelectOption>)}
          </NativeSelect>
          {error('providerId') && <FieldError>{error('providerId')}</FieldError>}
        </Field>
      </div>

      <div className="min-w-0 border-y px-4 py-6 sm:px-6 md:px-8 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:border-y-0 xl:border-l xl:px-7.5 xl:py-7">
        <div className="flex flex-col gap-7">
          <DayCalendar value={date} onChange={pickDate} today={today} isOpen={isOpen} caption={provider?.name} />
          <Section title={<span id="slots-label">{capitalize(formatDay(date))}</span>}
            action={!loading && slots.length > 0 && <span className="text-xs text-muted-foreground tabular-nums">{slots.length} {slots.length === 1 ? 'horario libre' : 'horarios libres'}</span>}>
            {loading ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-2" aria-busy>
                <span role="status" className="sr-only">Buscando horarios…</span>
                {Array.from({ length: 8 }, (_, i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-muted motion-reduce:animate-none pointer-coarse:h-11" />)}
              </div>
            ) : slots.length === 0 ? (
              <div className="flex flex-col items-start gap-3">
                <p className="text-muted-foreground">
                  {!providerId ? 'Elige un médico para ver sus horarios.' : calendar && calendar.schedule.length === 0 ? 'Este médico no tiene horario de consulta.' : calendar && !opensOn(calendar, date, timeZone) ? 'Ese día no hay consulta.' : 'No quedan horarios libres ese día.'}
                </p>
                {providerId && nextDay && <Button type="button" variant="outline" onClick={() => pickDate(nextDay)}>Ver {formatDay(nextDay)}</Button>}
              </div>
            ) : (
              <div role="radiogroup" aria-labelledby="slots-label" className="flex flex-col gap-4">
                {[...groups.entries()].map(([key, group]) => (
                  <div key={key} className="flex flex-col gap-2">
                    {branches && <p className="text-xs text-muted-foreground wrap-anywhere">{placeLabel(branches, group[0])}</p>}
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-2">
                      {group.map((item) => (
                        <label key={item.startsAt}
                          className="flex h-9 cursor-pointer items-center justify-center rounded-lg border bg-card font-medium tabular-nums transition-colors hover:bg-muted has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-panel pointer-coarse:h-11">
                          <input type="radio" name="slot" value={item.startsAt} checked={item.startsAt === startsAt} onChange={() => setStartsAt(item.startsAt)}
                            aria-invalid={error('startsAt') ? true : undefined} className="sr-only" />
                          {formatTime(item.startsAt, timeZone)}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {error('startsAt') && <FieldError className="mt-2">{error('startsAt')}</FieldError>}
          </Section>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-5.5 px-4 pt-6 pb-8 sm:px-6 md:px-8 xl:pt-0">
        <Field data-invalid={error('reason') ? true : undefined}>
          <FieldLabel htmlFor="reason"><span>Motivo de la consulta <span className="font-normal text-muted-foreground">(opcional)</span></span></FieldLabel>
          <Textarea id="reason" name="reason" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} placeholder="Revisión, primera vez, seguimiento…"
            aria-invalid={error('reason') ? true : undefined} className="min-h-0" />
          {error('reason') && <FieldError>{error('reason')}</FieldError>}
        </Field>

        <Section title="Resumen">
          <Facts>
            <Fact label="Día">{capitalize(formatDay(date))}</Fact>
            <Fact label="Hora">{loading ? <span className="text-muted-foreground">Buscando…</span> : slot ? `${formatTime(slot.startsAt, timeZone)} a ${formatTime(slot.endsAt, timeZone)}` : empty}</Fact>
            {branches && slot && !loading && <Fact label="Lugar">{placeLabel(branches, slot)}</Fact>}
            {selected && <Fact label="Precio">{formatPrice(selected.price)}</Fact>}
          </Facts>
          {moved && appointment.status === 'CONFIRMED' && (
            <p className="mt-2 text-muted-foreground">La cita volverá a “Programada”: confirma con el paciente el nuevo horario.</p>
          )}
        </Section>

        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="outline"><Link href={cancelHref}>Cancelar</Link></Button>
          <Button type="submit" disabled={pending || loading || !startsAt || !patient}>
            {appointment ? (pending ? 'Guardando…' : moved ? 'Reprogramar cita' : 'Guardar cambios') : pending ? 'Agendando…' : 'Agendar cita'}
          </Button>
        </div>
      </div>
    </form>
  );
}
