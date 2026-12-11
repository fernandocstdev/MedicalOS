import type { AppointmentStatusName, UserRoleName } from '@medicalos/types';

export interface Provider {
  id:              string;
  userId:          string;
  firstName:       string;
  lastName:        string;
  specialty:       string;
  licenseNumber:   string;
  /** Institución que expidió el título */
  degreeInstitution: string | null;
  defaultDuration: number;
}

/** Turno semanal: la sucursal y el consultorio donde consulta el médico en ese horario. */
export interface ScheduleInterval {
  dayOfWeek: number;
  startTime: string;
  endTime:   string;
  branchId:  string;
  roomId:    string | null;
}

/** Lugar de un turno o de un espacio libre. */
export interface Place { branchId: string; roomId: string | null }

export interface ScheduleBlock { id: string; startsAt: string; endsAt: string; reason: string | null }

export interface ProviderDetail extends Provider {
  schedule: ScheduleInterval[];
  blocks:   ScheduleBlock[];
}

export interface Availability {
  providerId:      string;
  date:            string;
  timeZone:        string;
  durationMinutes: number;
  schedule:        ({ startTime: string; endTime: string } & Place)[];
  blocks:          ScheduleBlock[];
  slots:           ({ startsAt: string; endsAt: string } & Place)[];
}

export interface StaffUser {
  id:         string;
  firstName:  string;
  lastName:   string;
  email:      string;
  role:       UserRoleName;
  isActive:   boolean;
  providerId: string | null;
}

/** Días en el orden de la semana laboral mexicana; `dayOfWeek` sigue la convención 0 = domingo. */
export const WEEK_DAYS = [
  { dayOfWeek: 1, label: 'Lunes',     short: 'Lun' },
  { dayOfWeek: 2, label: 'Martes',    short: 'Mar' },
  { dayOfWeek: 3, label: 'Miércoles', short: 'Mié' },
  { dayOfWeek: 4, label: 'Jueves',    short: 'Jue' },
  { dayOfWeek: 5, label: 'Viernes',   short: 'Vie' },
  { dayOfWeek: 6, label: 'Sábado',    short: 'Sáb' },
  { dayOfWeek: 0, label: 'Domingo',   short: 'Dom' },
] as const;

export const doctorName = (provider: Pick<Provider, 'firstName' | 'lastName'>) =>
  `${provider.firstName} ${provider.lastName}`;

/** Fecha de hoy (`AAAA-MM-DD`) en la zona horaria de la clínica. */
export const todayIn = (timeZone: string, now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** `2026-12-08` → `2026-12-09` (o `-1` para el día anterior). */
export function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** `2026-12-08` → `martes 8 de diciembre de 2026` */
export const formatLongDate = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });

/** Instante ISO → `09:30` en la hora de la clínica. */
export const formatTime = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleTimeString('es-MX', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Instante ISO → `24 dic 2026, 09:30` en la hora de la clínica. */
export const formatDateTime = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleString('es-MX', {
    timeZone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });

export type AppointmentStatus = AppointmentStatusName;

export interface Appointment {
  id:                 string;
  startsAt:           string;
  endsAt:             string;
  status:             AppointmentStatus;
  reason:             string | null;
  arrivedAt:          string | null;
  cancelledAt:        string | null;
  cancellationReason: string | null;
  createdAt:          string;
  provider:           { id: string; firstName: string; lastName: string; specialty: string };
  patient:            { id: string; firstName: string; lastName: string; phone: string };
  branch:             { id: string; name: string };
  room:               { id: string; name: string } | null;
  /** `price`: precio actual del catálogo (`"600.00"`) */
  service:            { id: string; name: string; price: string } | null;
  encounter:          { id: string; status: 'DRAFT' | 'SIGNED' } | null;
}

/** Fecha local (`AAAA-MM-DD`) de un instante en la zona de la clínica. */
export const localDateOf = (iso: string, timeZone: string) => todayIn(timeZone, new Date(iso));

/** Minutos desde la medianoche local de un instante (`09:30` → 570). */
export function minutesOfDay(iso: string, timeZone: string): number {
  const [hour, minute] = formatTime(iso, timeZone).split(':').map(Number);
  return hour * 60 + minute;
}

/** `09:30` → 570 */
export const minutesOf = (time: string) => {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
};

/** Lunes de la semana de una fecha. */
export function weekStart(date: string): string {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return shiftDate(date, day === 0 ? -6 : 1 - day);
}

/** `2026-12-14` → `lun 14` */
export const formatShortDay = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).replace('.', '');

/** Instante ISO → `lunes 14 de diciembre, 09:30` en la hora de la clínica. */
export const formatAppointmentDate = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleString('es-MX', {
    timeZone, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });

/** Primera letra en mayúscula: las fechas de `toLocale*` en español empiezan en minúscula. */
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
