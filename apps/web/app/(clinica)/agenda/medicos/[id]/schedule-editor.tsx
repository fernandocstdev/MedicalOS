'use client';

import { PlusIcon, XIcon } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { WEEK_DAYS, type ScheduleInterval } from '@/lib/agenda';
import { saveSchedule, type ScheduleState } from '../actions';

type Row = { key: number; startTime: string; endTime: string };
type Week = Record<number, Row[]>;

let nextKey = 0;
const row = (startTime: string, endTime: string): Row => ({ key: nextKey++, startTime, endTime });

/** `09:30` + 60 → `10:30`, sin pasar de `23:55`. */
function addMinutes(time: string, minutes: number): string {
  const [hour, minute] = time.split(':').map(Number);
  const total = Math.min(hour * 60 + minute + minutes, 23 * 60 + 55);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Turno sugerido: 09:00–14:00 el primero; los siguientes, después del último (por la tarde si se puede). */
function suggestRow(rows: Row[]): Row {
  const last = rows.at(-1);
  if (!last) return row('09:00', '14:00');
  const start = last.endTime < '16:00' ? '16:00' : last.endTime;
  return row(start, start < '20:00' ? '20:00' : addMinutes(start, 60));
}

function toWeek(schedule: ScheduleInterval[]): Week {
  const week: Week = Object.fromEntries(WEEK_DAYS.map(({ dayOfWeek }) => [dayOfWeek, []]));
  for (const interval of schedule) week[interval.dayOfWeek].push(row(interval.startTime, interval.endTime));
  return week;
}

/** Lista plana en el orden de la semana; el índice coincide con el de los errores de validación. */
const toIntervals = (week: Week): ScheduleInterval[] =>
  WEEK_DAYS.flatMap(({ dayOfWeek }) => week[dayOfWeek].map(({ startTime, endTime }) => ({ dayOfWeek, startTime, endTime })));

/** Editor del horario semanal: turnos por día (se permiten turnos partidos). */
export function ScheduleEditor({ providerId, schedule }: { providerId: string; schedule: ScheduleInterval[] }) {
  const [week, setWeek] = useState(() => toWeek(schedule));
  const [state, setState] = useState<ScheduleState>({});
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();

  const update = (next: Week) => { setWeek(next); setDirty(true); setState({}); };
  const setDay = (day: number, rows: Row[]) => update({ ...week, [day]: rows });

  const addRow = (day: number) => setDay(day, [...week[day], suggestRow(week[day])]);
  const copyMondayToWeekdays = () => {
    const monday = week[1];
    update({ ...week, ...Object.fromEntries([2, 3, 4, 5].map((day) => [day, monday.map((r) => row(r.startTime, r.endTime))])) });
  };
  const save = () => startTransition(async () => {
    const result = await saveSchedule(providerId, toIntervals(week));
    setState(result);
    if (result.saved) setDirty(false);
  });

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
                      <Input type="time" step={300} value={current.startTime} required className="min-w-0 flex-1 sm:w-36 sm:flex-none"
                        aria-label={`${label}, turno ${position + 1}: inicio`} aria-invalid={error ? true : undefined}
                        onChange={(event) => change({ startTime: event.target.value })} />
                      <span className="text-muted-foreground">a</span>
                      <Input type="time" step={300} value={current.endTime} required className="min-w-0 flex-1 sm:w-36 sm:flex-none"
                        aria-label={`${label}, turno ${position + 1}: fin`} aria-invalid={error ? true : undefined}
                        onChange={(event) => change({ endTime: event.target.value })} />
                      <Button type="button" variant="ghost" size="icon" aria-label={`Quitar turno ${position + 1} del ${label.toLowerCase()}`}
                        onClick={() => setDay(dayOfWeek, week[dayOfWeek].filter((r) => r.key !== current.key))}>
                        <XIcon />
                      </Button>
                    </div>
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

      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="outline" onClick={copyMondayToWeekdays} disabled={week[1].length === 0}>
          Copiar el lunes de martes a viernes
        </Button>
        <Button type="button" onClick={save} disabled={pending || !dirty}>
          {pending ? 'Guardando…' : 'Guardar horario'}
        </Button>
      </div>
    </div>
  );
}
