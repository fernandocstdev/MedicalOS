'use client';

import { SearchIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { formatTime, type Availability } from '@/lib/agenda';
import { formatPhone, type PatientSummary } from '@/lib/patients';
import { createAppointment, loadSlots, searchPatients, type AppointmentFormState } from '../actions';

interface Props {
  providers:      { id: string; name: string }[];
  timeZone:       string;
  today:          string;
  initial:        { providerId: string; date: string; startsAt: string };
  initialSlots:   Availability['slots'];
  initialPatient: PatientSummary | null;
}

/** Agendar: médico → fecha → horario libre → paciente → motivo. */
export function AppointmentForm({ providers, timeZone, today, initial, initialSlots, initialPatient }: Props) {
  const [state, formAction, pending] = useActionState<AppointmentFormState, FormData>(createAppointment, {});
  const [providerId, setProviderId] = useState(initial.providerId);
  const [date, setDate]             = useState(initial.date);
  const [slots, setSlots]           = useState(initialSlots);
  const [startsAt, setStartsAt]     = useState(initial.startsAt);
  const [loadingSlots, startLoadingSlots] = useTransition();

  const [patient, setPatient] = useState(initialPatient);
  const [query, setQuery]     = useState('');
  const [results, setResults] = useState<PatientSummary[]>([]);
  const [searching, startSearching] = useTransition();

  const refreshSlots = (nextProvider: string, nextDate: string) => {
    setStartsAt('');
    if (!nextProvider || !nextDate) { setSlots([]); return; }
    startLoadingSlots(async () => setSlots(await loadSlots(nextProvider, nextDate)));
  };

  // Si el horario elegido dejó de estar libre al guardar, se recargan los espacios del día
  useEffect(() => {
    if (state.staleSlots) refreshSlots(providerId, date);
  }, [state]); // solo al recibir una respuesta nueva del servidor

  // Búsqueda con una pausa corta para no consultar en cada tecla
  useEffect(() => {
    if (patient || query.trim().length < 2) { setResults([]); return; }
    const timer = setTimeout(() => startSearching(async () => setResults(await searchPatients(query))), 250);
    return () => clearTimeout(timer);
  }, [query, patient]);

  const error = (name: string) => state.fieldErrors?.[name];

  return (
    <form action={formAction} noValidate>
      <input type="hidden" name="providerId" value={providerId} />
      <input type="hidden" name="startsAt" value={startsAt} />
      <input type="hidden" name="patientId" value={patient?.id ?? ''} />

      <Card>
        <CardContent className="flex flex-col gap-6">
          {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}

          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
            <Field data-invalid={error('providerId') ? true : undefined}>
              <FieldLabel htmlFor="provider">Médico</FieldLabel>
              <NativeSelect id="provider" value={providerId} className="w-full"
                onChange={(event) => { setProviderId(event.target.value); refreshSlots(event.target.value, date); }}>
                <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
                {providers.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}</NativeSelectOption>)}
              </NativeSelect>
              {error('providerId') && <FieldError>{error('providerId')}</FieldError>}
            </Field>

            <Field>
              <FieldLabel htmlFor="date">Fecha</FieldLabel>
              <Input id="date" type="date" value={date} min={today}
                onChange={(event) => { setDate(event.target.value); refreshSlots(providerId, event.target.value); }} />
            </Field>
          </div>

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
              <div role="radiogroup" aria-labelledby="slots-label" className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {slots.map((slot) => {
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
            )}
            {error('startsAt') && <FieldError>{error('startsAt')}</FieldError>}
          </Field>

          <Field data-invalid={error('patientId') ? true : undefined}>
            <FieldLabel htmlFor="patient-search">Paciente</FieldLabel>
            {patient ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2">
                <div>
                  <div className="text-sm font-medium">{patient.firstName} {patient.lastName}</div>
                  <div className="text-xs text-muted-foreground tabular-nums">{formatPhone(patient.phone)}</div>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => { setPatient(null); setQuery(''); }}>
                  <XIcon /> Cambiar
                </Button>
              </div>
            ) : (
              <div>
                <div className="relative">
                  <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input id="patient-search" value={query} onChange={(event) => setQuery(event.target.value)}
                    placeholder="Nombre, apellido, teléfono o CURP" autoComplete="off" className="pl-9"
                    aria-invalid={error('patientId') ? true : undefined} aria-controls="patient-results" />
                </div>
                {query.trim().length >= 2 && (
                  <ul id="patient-results" role="listbox" aria-label="Pacientes encontrados"
                    className="mt-2 flex flex-col divide-y rounded-lg border bg-card">
                    {searching && results.length === 0 ? (
                      <li className="px-3 py-2 text-sm text-muted-foreground">Buscando…</li>
                    ) : results.length === 0 ? (
                      <li className="px-3 py-2 text-sm text-muted-foreground">
                        Sin resultados.{' '}
                        <Link href="/pacientes/nuevo" target="_blank" className="text-primary underline">Registrar paciente</Link>
                      </li>
                    ) : results.map((item) => (
                      <li key={item.id} role="option" aria-selected={false}>
                        <button type="button" onClick={() => setPatient(item)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50">
                          <span className="font-medium">{item.lastName}, {item.firstName}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">{formatPhone(item.phone)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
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
          <Button type="submit" disabled={pending || !startsAt || !patient}>{pending ? 'Agendando…' : 'Agendar cita'}</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
