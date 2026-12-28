import { z } from 'zod';
import { durationSchema } from './agenda';
import { calendarDateSchema } from './calendar-date';

const MAX_RANGE_DAYS = 42;

const optionalText = (max: number) => z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z.string().trim().max(max, `Máximo ${max} caracteres`).nullable().optional(),
);

export const createAppointmentSchema = z.object({
  providerId:      z.string().uuid('Selecciona un médico'),
  patientId:       z.string().uuid('Selecciona un paciente'),
  /** Instante de inicio con zona (`2026-12-14T15:00:00.000Z`), tal como lo entrega la disponibilidad */
  startsAt:        z.string().datetime({ offset: true, message: 'Selecciona un horario' }),
  /** Servicio del catálogo que ofrece el médico: la cita dura lo que dura el servicio */
  serviceId:       z.preprocess((value) => (value === '' ? undefined : value), z.string().uuid('Servicio inválido').optional()),
  /** Sin servicio: por defecto, la duración de consulta del médico */
  durationMinutes: durationSchema.optional(),
  reason:          optionalText(500),
}).strict().refine((value) => !(value.serviceId && value.durationMinutes), {
  message: 'Indica la duración o el servicio, no ambos', path: ['serviceId'],
});

/** Editar o reprogramar: solo los campos que cambian. */
export const updateAppointmentSchema = z.object({
  providerId: z.string().uuid('Selecciona un médico').optional(),
  startsAt:   z.string().datetime({ offset: true, message: 'Selecciona un horario' }).optional(),
  /** `null` o vacío: consulta estándar del médico */
  serviceId:  z.preprocess((value) => (value === '' ? null : value), z.string().uuid('Servicio inválido').nullable().optional()),
  reason:     optionalText(500),
}).strict().refine((value) => Object.values(value).some((item) => item !== undefined), 'Sin cambios');

/** Estados a los que se puede mover una cita; `PENDING` es solo el inicial. */
export const appointmentTargetStatusSchema = z.enum(['CONFIRMED', 'WAITING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'], {
  error: 'Estado inválido',
});

export const updateAppointmentStatusSchema = z.object({
  status:             appointmentTargetStatusSchema,
  cancellationReason: optionalText(500),
}).strict();

/**
 * Citas por rango de fechas locales (calendario) o de un paciente (su ficha).
 * Sin paciente, el rango es obligatorio y de hasta 6 semanas.
 */
export const listAppointmentsQuerySchema = z.object({
  from:       calendarDateSchema.optional(),
  to:         calendarDateSchema.optional(),
  providerId: z.string().uuid().optional(),
  patientId:  z.string().uuid().optional(),
  branchId:   z.string().uuid().optional(),
})
  .refine((query) => Boolean(query.patientId) || (Boolean(query.from) && Boolean(query.to)), {
    message: 'Indica el rango de fechas', path: ['from'],
  })
  .refine((query) => Boolean(query.from) === Boolean(query.to), { message: 'Indica inicio y fin', path: ['to'] })
  .refine((query) => !query.from || !query.to || query.from <= query.to, { message: 'Rango inválido', path: ['to'] })
  .refine((query) => {
    if (!query.from || !query.to) return true;
    return (Date.parse(query.to) - Date.parse(query.from)) / 86_400_000 < MAX_RANGE_DAYS;
  }, { message: `Hasta ${MAX_RANGE_DAYS} días`, path: ['to'] });

export type CreateAppointmentInput       = z.infer<typeof createAppointmentSchema>;
export type UpdateAppointmentInput       = z.infer<typeof updateAppointmentSchema>;
export type UpdateAppointmentStatusInput = z.infer<typeof updateAppointmentStatusSchema>;
export type ListAppointmentsQuery        = z.infer<typeof listAppointmentsQuerySchema>;
