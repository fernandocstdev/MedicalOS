import { EDITABLE_APPOINTMENT_STATUSES, type AppointmentStatusName, type ProviderStatusName, type UserRoleName } from '@medicalos/types';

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

/** Renglón de `GET /providers`. */
export interface ProviderListItem extends Provider {
  status: ProviderStatusName;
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

/** Cuándo consulta un médico, para saber qué días ofrecer. Sin motivos ni lugares: llega al navegador. */
export interface ProviderCalendar {
  schedule: Pick<ScheduleInterval, 'dayOfWeek' | 'startTime' | 'endTime'>[];
  blocks:   Pick<ScheduleBlock, 'startsAt' | 'endsAt'>[];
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

/** Horario que se propone a quien aún no tiene: lunes a viernes, mañana y tarde. */
export const suggestedWeek = (branchId: string): ScheduleInterval[] => [1, 2, 3, 4, 5].flatMap((dayOfWeek) => [
  { dayOfWeek, startTime: '09:00', endTime: '14:00', branchId, roomId: null },
  { dayOfWeek, startTime: '16:00', endTime: '19:00', branchId, roomId: null },
]);

/** `Laura Méndez` → `LM` */
export const initials = ({ firstName, lastName }: { firstName: string; lastName: string }) =>
  `${[...firstName][0] ?? ''}${[...lastName][0] ?? ''}`.toUpperCase();

/** Especialidad del catálogo de la clínica. `hasForm`: su consulta tiene campos propios. */
export interface SpecialtyOption { id: string; name: string; confidential: boolean; hasForm: boolean }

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

const isThisYear = (date: string) => date.startsWith(`${new Date().getFullYear()}-`);

/** `2026-12-08` → `martes 8 de diciembre`; con el año solo si no es el actual. */
export const formatDay = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long', ...(isThisYear(date) ? {} : { year: 'numeric' }), timeZone: 'UTC',
  }).replace(',', '');

/** Instante ISO → `09:30` en la hora de la clínica. */
export const formatTime = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleTimeString('es-MX', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Instante ISO → `24 dic 2026, 09:30` en la hora de la clínica. */
export const formatDateTime = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleString('es-MX', {
    timeZone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });

/** Instante ISO → `24 dic` en la hora de la clínica; con el año solo si no es el actual. */
export function formatShortDate(iso: string, timeZone: string): string {
  const date = localDateOf(iso, timeZone);
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', ...(isThisYear(date) ? {} : { year: 'numeric' }), timeZone: 'UTC' });
}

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
  encounter:          { id: string; status: 'DRAFT' | 'SIGNED' | 'CANCELLED' } | null;
}

/** `GET /appointments/:id` */
export interface AppointmentDetail extends Appointment {
  /** Cuándo se le recordó al paciente el horario actual */
  reminderSentAt: string | null;
}

/** Se puede editar o reprogramar: el paciente no ha llegado y nadie abrió su consulta. */
export const canEditAppointment = ({ status, encounter }: Pick<Appointment, 'status' | 'encounter'>) =>
  EDITABLE_APPOINTMENT_STATUSES.includes(status) && !encounter;

/** La próxima cita del paciente con ese médico, si ya tiene. */
export const nextAppointment = (appointments: Appointment[], providerId: string, now = Date.now()) =>
  appointments
    .filter(({ provider, status, startsAt }) => provider.id === providerId && EDITABLE_APPOINTMENT_STATUSES.includes(status) && Date.parse(startsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];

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

/** Días de las semanas completas (lunes a domingo) que cubren un mes `AAAA-MM`: de 28 a 42. */
export function monthDays(month: string): string[] {
  const days: string[] = [];
  for (let day = weekStart(`${month}-01`); day.slice(0, 7) <= month || days.length % 7 !== 0; day = shiftDate(day, 1)) days.push(day);
  return days;
}

/** Misma fecha en otro mes; el 31 pasa al último día si el mes es más corto. */
export function shiftMonth(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last))).toISOString().slice(0, 10);
}

/** `2026-12` → `diciembre 2026` */
export const formatMonth = (month: string) =>
  new Date(`${month}-01T12:00:00Z`).toLocaleDateString('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(' de ', ' ');

/** `21 a 25 dic`, o `28 dic a 1 ene` si cruza de mes; con el año solo si no es el actual. */
export function formatWeek(from: string, to: string): string {
  const day   = (date: string) => Number(date.slice(8));
  const month = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('es-MX', { month: 'short', timeZone: 'UTC' }).replace('.', '');
  const start = from.slice(0, 7) === to.slice(0, 7) ? day(from) : `${day(from)} ${month(from)}`;
  return `${start} a ${day(to)} ${month(to)}${isThisYear(from) ? '' : ` ${to.slice(0, 4)}`}`;
}

/**
 * Texto del botón con que quien ve la cita abre su consulta, o `null` si no le toca o aún no puede.
 * El médico abre la suya (también si la cita ya se completó sin nota); Enfermería, para tomar signos vitales.
 * Nunca antes del día de la cita: la pasaría a "en consulta".
 */
export function encounterAction(
  { provider, encounter, status, startsAt }: Appointment, user: { role: UserRoleName; providerId: string | null }, today: string, timeZone: string,
): string | null {
  const own = user.providerId === provider.id;
  if (encounter?.status === 'SIGNED' || status === 'CANCELLED' || status === 'NO_SHOW' || localDateOf(startsAt, timeZone) > today) return null;
  if (!own) return user.role === 'NURSE' && status !== 'COMPLETED' ? 'Signos vitales' : null;
  return encounter && status !== 'WAITING' ? 'Continuar consulta' : 'Iniciar consulta';
}

export const appointmentMinutes = ({ startsAt, endsAt }: Pick<Appointment, 'startsAt' | 'endsAt'>) => (Date.parse(endsAt) - Date.parse(startsAt)) / 60_000;

/** Agrega el horario actual de la cita en su día: puede no caer en los espacios regulares, o ya haber pasado. */
export function withCurrentSlot(slots: Availability['slots'], appointment: Appointment, date: string, timeZone: string): Availability['slots'] {
  const { startsAt, endsAt, branch, room } = appointment;
  if (localDateOf(startsAt, timeZone) !== date || slots.some((slot) => slot.startsAt === startsAt)) return slots;
  return [...slots, { startsAt, endsAt, branchId: branch.id, roomId: room?.id ?? null }].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** El médico consulta ese día: tiene algún turno que no está bloqueado completo. No dice si le quedan espacios. */
export function opensOn({ schedule, blocks }: ProviderCalendar, date: string, timeZone: string): boolean {
  const local   = (iso: string) => `${localDateOf(iso, timeZone)}T${formatTime(iso, timeZone)}`;
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  return schedule.some(({ dayOfWeek, startTime, endTime }) => dayOfWeek === weekday
    && !blocks.some(({ startsAt, endsAt }) => local(startsAt) <= `${date}T${startTime}` && local(endsAt) >= `${date}T${endTime}`));
}

/** El primer día en que consulta, desde `from`, o `null` si no hay ninguno en seis meses. */
export function nextOpenDay(calendar: ProviderCalendar, from: string, timeZone: string): string | null {
  for (let i = 0, date = from; i < 184; i++, date = shiftDate(date, 1)) if (opensOn(calendar, date, timeZone)) return date;
  return null;
}
