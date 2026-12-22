'use client';

import { PlusIcon, XIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type ReactNode } from 'react';
import { StepActions } from '@/components/onboarding-shell';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { WEEK_DAYS, type Place, type ScheduleInterval } from '@/lib/agenda';
import type { Branch } from '@/lib/branches';
import { saveSchedule, type ScheduleState } from '../actions';

type Row = { key: number; startTime: string; endTime: string } & Place;
type Week = Record<number, Row[]>;

let nextKey = 0;
const row = (startTime: string, endTime: string, place: Place): Row => ({ key: nextKey++, startTime, endTime, ...place });

/** `09:30` + 60 → `10:30`, sin pasar de `23:55`. */
function addMinutes(time: string, minutes: number): string {
  const [hour, minute] = time.split(':').map(Number);
  const total = Math.min(hour * 60 + minute + minutes, 23 * 60 + 55);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Turno sugerido: 09:00–14:00 el primero; los siguientes, después del último (por la tarde si se puede).
 * Toma el lugar del turno anterior del día, o el del último turno capturado en la semana.
 */
function suggestRow(rows: Row[], fallback: Place): Row {
  const last = rows.at(-1);
  if (!last) return row('09:00', '14:00', fallback);
  const start = last.endTime < '16:00' ? '16:00' : last.endTime;
  return row(start, start < '20:00' ? '20:00' : addMinutes(start, 60), { branchId: last.branchId, roomId: last.roomId });
}

function toWeek(schedule: ScheduleInterval[]): Week {
  const week: Week = Object.fromEntries(WEEK_DAYS.map(({ dayOfWeek }) => [dayOfWeek, []]));
  for (const interval of schedule) week[interval.dayOfWeek].push(row(interval.startTime, interval.endTime, interval));
  return week;
}

/** Lista plana en el orden de la semana; el índice coincide con el de los errores de validación. */
const toIntervals = (week: Week): ScheduleInterval[] =>
  WEEK_DAYS.flatMap(({ dayOfWeek }) =>
    week[dayOfWeek].map(({ startTime, endTime, branchId, roomId }) => ({ dayOfWeek, startTime, endTime, branchId, roomId })));

/** En móvil, sin el reloj para que quepa la hora con a.m. o p.m.: al tocar el campo se abre el selector del teléfono */
const TIME_INPUT = 'min-w-0 flex-1 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:w-36 sm:flex-none';

interface Props {
  providerId: string;
  schedule:   ScheduleInterval[];
  /** Sucursales activas con sus consultorios activos */
  branches:   Branch[];
  /** Mostrar sucursal y consultorio por turno (la clínica tiene más de una sucursal o consultorios) */
  showPlaces: boolean;
  /** `schedule` es una propuesta sin guardar: se puede guardar tal cual */
  suggested?: boolean;
  /** Adónde ir después de guardar (configuración inicial) */
  nextHref?:  string;
  /** Configuración inicial: regresar y saltar, junto al botón de guardar */
  nav?:       ReactNode;
}

/** Editor del horario semanal: turnos por día (se permiten turnos partidos), cada uno en su sucursal y consultorio. */
export function ScheduleEditor({ providerId, schedule, branches, showPlaces, suggested = false, nextHref, nav }: Props) {
  const router = useRouter();
  const [week, setWeek] = useState(() => toWeek(schedule));
  const [state, setState] = useState<ScheduleState>({});
  const [dirty, setDirty] = useState(suggested);
  const [pending, startTransition] = useTransition();

  const update = (next: Week) => { setWeek(next); setDirty(true); setState({}); };
  const setDay = (day: number, rows: Row[]) => update({ ...week, [day]: rows });

  const lastPlace = (): Place => {
    const last = toIntervals(week).at(-1);
    return last ? { branchId: last.branchId, roomId: last.roomId } : { branchId: branches[0]?.id ?? '', roomId: null };
  };
  const addRow = (day: number) => setDay(day, [...week[day], suggestRow(week[day], lastPlace())]);
  const copyMondayToWeekdays = () => {
    const monday = week[1];
    update({ ...week, ...Object.fromEntries([2, 3, 4, 5].map((day) => [day, monday.map((r) => row(r.startTime, r.endTime, r))])) });
  };
  const save = () => startTransition(async () => {
    const result = await saveSchedule(providerId, toIntervals(week));
    setState(result);
    if (!result.saved) return;
    setDirty(false);
    if (nextHref) router.push(nextHref);
  });

  const copyButton = (
    <Button type="button" variant="outline" onClick={copyMondayToWeekdays} disabled={week[1].length === 0}>
      Copiar el lunes de martes a viernes
    </Button>
  );
  const saveButton = (
    <Button type="button" onClick={save} disabled={pending || !dirty}>
      {pending ? 'Guardando…' : nextHref ? 'Guardar y continuar' : 'Guardar horario'}
    </Button>
  );

  // Índice de cada renglón en la lista plana, para ubicar los errores
  let flatIndex = 0;

  return (
    <div className="flex flex-col gap-4">
      {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
      {state.saved && <Alert><AlertDescription>Horario guardado.</AlertDescription></Alert>}

      <ul className="flex flex-col divide-y">
        {WEEK_DAYS.map(({ dayOfWeek, label }) => (
          <li key={dayOfWeek} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
            <span className="w-28 shrink-0 pt-1.5 text-sm font-medium">{label}</span>
            <div className="flex flex-1 flex-col gap-2">
              {week[dayOfWeek].length === 0 && <span className="pt-1.5 text-sm text-muted-foreground">No consulta</span>}
              {week[dayOfWeek].map((current, position) => {
                const index = flatIndex++;
                const error = state.fieldErrors?.[`intervals.${index}`];
                const change = (patch: Partial<Row>) =>
                  setDay(dayOfWeek, week[dayOfWeek].map((r) => (r.key === current.key ? { ...r, ...patch } : r)));
                return (
                  <div key={current.key} className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <Input type="time" step={300} value={current.startTime} required className={TIME_INPUT}
                        aria-label={`${label}, turno ${position + 1}: inicio`} aria-invalid={error ? true : undefined}
                        onChange={(event) => change({ startTime: event.target.value })} />
                      <span className="text-muted-foreground">a</span>
                      <Input type="time" step={300} value={current.endTime} required className={TIME_INPUT}
                        aria-label={`${label}, turno ${position + 1}: fin`} aria-invalid={error ? true : undefined}
                        onChange={(event) => change({ endTime: event.target.value })} />
                      <Button type="button" variant="ghost" size="icon" aria-label={`Quitar turno ${position + 1} del ${label.toLowerCase()}`}
                        onClick={() => setDay(dayOfWeek, week[dayOfWeek].filter((r) => r.key !== current.key))}>
                        <XIcon />
                      </Button>
                    </div>
                    {showPlaces && (
                      <PlacePicker
                        branches={branches} value={current} label={`${label}, turno ${position + 1}`}
                        onChange={(place) => change(place)}
                      />
                    )}
                    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                  </div>
                );
              })}
            </div>
            <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => addRow(dayOfWeek)}>
              <PlusIcon /> {week[dayOfWeek].length === 0 ? 'Agregar horario' : 'Otro turno'}
            </Button>
          </li>
        ))}
      </ul>

      {nav ? (
        <>
          <div>{copyButton}</div>
          <StepActions nav={nav}>{saveButton}</StepActions>
        </>
      ) : (
        <div className="flex flex-wrap justify-between gap-2">{copyButton}{saveButton}</div>
      )}
    </div>
  );
}

/** Sucursal (si hay más de una) y consultorio de un turno; al cambiar de sucursal se quita el consultorio. */
function PlacePicker({ branches, value, label, onChange }: {
  branches: Branch[];
  value:    Place;
  label:    string;
  onChange: (place: Place) => void;
}) {
  const branch = branches.find((item) => item.id === value.branchId);
  return (
    <div className="flex flex-wrap gap-2">
      {branches.length > 1 && (
        <NativeSelect aria-label={`${label}: sucursal`} value={value.branchId} className="w-full sm:w-44"
          onChange={(event) => onChange({ branchId: event.target.value, roomId: null })}>
          {!branch && <NativeSelectOption value="" disabled>Sucursal…</NativeSelectOption>}
          {branches.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}</NativeSelectOption>)}
        </NativeSelect>
      )}
      {branch && branch.rooms.length > 0 && (
        <NativeSelect aria-label={`${label}: consultorio`} value={value.roomId ?? ''} className="w-full sm:w-44"
          onChange={(event) => onChange({ branchId: value.branchId, roomId: event.target.value || null })}>
          <NativeSelectOption value="">Sin consultorio</NativeSelectOption>
          {branch.rooms.map((room) => <NativeSelectOption key={room.id} value={room.id}>{room.name}</NativeSelectOption>)}
        </NativeSelect>
      )}
    </div>
  );
}
