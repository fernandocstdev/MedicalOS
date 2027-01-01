'use client';

import { PlusIcon, XIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { startTransition as startClosing, useState, useTransition, type ReactNode } from 'react';
import { StepActions } from '@/components/step-actions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { WEEK_DAYS, type Place, type ScheduleInterval } from '@/lib/agenda';
import { placeKey, type Branch } from '@/lib/branches';
import { cn } from '@/lib/utils';
import { saveSchedule, type ScheduleState } from './actions';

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
const TIME_INPUT = 'min-w-0 flex-1 max-sm:px-2 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:w-33 sm:flex-none';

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
  /** Al guardar o cancelar. Sin él, el editor siempre está abierto */
  onClose?:   () => void;
  /** Cómo va quedando la semana, sin guardar */
  onChange?:  (schedule: ScheduleInterval[]) => void;
}

/** Editor del horario semanal: turnos por día (se permiten turnos partidos), cada uno en su sucursal y consultorio. */
export function ScheduleEditor({ providerId, schedule, branches, showPlaces, suggested = false, nextHref, nav, onClose, onChange }: Props) {
  const router = useRouter();
  const [week, setWeek] = useState(() => toWeek(schedule));
  const [state, setState] = useState<ScheduleState>({});
  const [dirty, setDirty] = useState(suggested);
  const [pending, startTransition] = useTransition();

  const update = (next: Week) => { setWeek(next); setDirty(true); setState({}); onChange?.(toIntervals(next)); };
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
    else if (onClose) startClosing(onClose);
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
    <div className="flex flex-col gap-3.5 text-sm">
      {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}

      <ul className="flex flex-col divide-y">
        {WEEK_DAYS.map(({ dayOfWeek, label }) => {
          const add = week[dayOfWeek].length === 0 ? `Agregar horario el ${label.toLowerCase()}` : `Agregar otro turno el ${label.toLowerCase()}`;
          return (
            <li key={dayOfWeek} className="flex flex-wrap gap-x-3 gap-y-1.5 py-2.5 sm:flex-nowrap">
              <span className="w-21 shrink-0 font-medium max-sm:w-full sm:leading-9">{label}</span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                {week[dayOfWeek].length === 0 && <span className="leading-9 text-muted-foreground">No consulta</span>}
                {week[dayOfWeek].map((current, position) => {
                  const index = flatIndex++;
                  const error = state.fieldErrors?.[`intervals.${index}`];
                  const errorId = `turno-${current.key}-error`;
                  const change = (patch: Partial<Row>) =>
                    setDay(dayOfWeek, week[dayOfWeek].map((r) => (r.key === current.key ? { ...r, ...patch } : r)));
                  const time = { type: 'time', step: 300, required: true, className: TIME_INPUT, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? errorId : undefined } as const;
                  return (
                    <div key={current.key} className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className={cn('flex min-w-0 items-center gap-2 max-sm:flex-1', showPlaces && 'max-sm:basis-full')}>
                          <Input {...time} value={current.startTime} aria-label={`${label}, turno ${position + 1}: inicio`}
                            onChange={(event) => change({ startTime: event.target.value })} />
                          <span className="text-muted-foreground">a</span>
                          <Input {...time} value={current.endTime} aria-label={`${label}, turno ${position + 1}: fin`}
                            onChange={(event) => change({ endTime: event.target.value })} />
                        </div>
                        {showPlaces && <PlacePicker branches={branches} value={current} label={`${label}, turno ${position + 1}: lugar`} onChange={change} />}
                        <Button type="button" variant="ghost" size="icon" aria-label={`Quitar turno ${position + 1} del ${label.toLowerCase()}`} title="Quitar turno"
                          onClick={() => setDay(dayOfWeek, week[dayOfWeek].filter((r) => r.key !== current.key))}>
                          <XIcon strokeWidth={1.75} />
                        </Button>
                      </div>
                      {error && <p id={errorId} role="alert" className="text-destructive">{error}</p>}
                    </div>
                  );
                })}
              </div>
              <Button type="button" variant="ghost" size="icon" className="sm:mt-0.5" aria-label={add} title={add} onClick={() => addRow(dayOfWeek)}><PlusIcon strokeWidth={1.75} /></Button>
            </li>
          );
        })}
      </ul>

      {nav ? (
        <>
          <div>{copyButton}</div>
          <StepActions nav={nav}>{saveButton}</StepActions>
        </>
      ) : (
        <div className="flex flex-wrap justify-between gap-2">
          {copyButton}
          <div className="ml-auto flex gap-2">
            {onClose && <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancelar</Button>}
            {saveButton}
          </div>
        </div>
      )}
    </div>
  );
}

/** Lugares que se pueden elegir, en una sola lista: `Norte · Consultorio 2`. Con una sucursal se omite su nombre. */
const placeOptions = (branches: Branch[]) => branches.flatMap((branch) => {
  const many = branches.length > 1;
  const name = (room: string) => (many ? `${branch.name} · ${room}` : room);
  return [
    ...branch.rooms.map((room) => ({ label: name(room.name), place: { branchId: branch.id, roomId: room.id } })),
    { label: branch.rooms.length > 0 ? name(many ? 'sin consultorio' : 'Sin consultorio') : branch.name, place: { branchId: branch.id, roomId: null } },
  ];
});

/** Sucursal y consultorio de un turno, en un solo campo. */
function PlacePicker({ branches, value, label, onChange }: {
  branches: Branch[];
  value:    Place;
  label:    string;
  onChange: (place: Place) => void;
}) {
  const options = placeOptions(branches);
  const key     = placeKey(value);
  const current = options.find(({ place }) => placeKey(place) === key);
  return (
    <NativeSelect aria-label={label} title={current?.label} value={key} className="min-w-0 flex-1 basis-36"
      onChange={(event) => { const next = options.find(({ place }) => placeKey(place) === event.target.value); if (next) onChange(next.place); }}>
      {/* El lugar guardado ya no está activo */}
      {!current && <NativeSelectOption value={key} disabled>Elige el lugar…</NativeSelectOption>}
      {options.map(({ label: text, place }) => <NativeSelectOption key={placeKey(place)} value={placeKey(place)}>{text}</NativeSelectOption>)}
    </NativeSelect>
  );
}
