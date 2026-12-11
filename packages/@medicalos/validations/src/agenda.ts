import { z } from 'zod';
import { optionalText } from './patient';

/** Hora local de la clínica en formato 24 h `HH:mm`. */
export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (HH:mm)');

/** Fecha de calendario `AAAA-MM-DD` que existe. */
export const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato AAAA-MM-DD')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, 'Fecha inválida');

/** Fecha y hora local `AAAA-MM-DDTHH:mm`, como la entrega `<input type="datetime-local">`. */
export const localDateTimeSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/, 'Fecha y hora inválidas')
  .refine((value) => calendarDateSchema.safeParse(value.slice(0, 10)).success, 'Fecha inválida');

/** Duración de una consulta en minutos: de 5 en 5, hasta 4 horas. */
export const durationSchema = z.coerce
  .number({ invalid_type_error: 'Duración inválida' })
  .int('Duración inválida')
  .min(5, 'Mínimo 5 minutos')
  .max(240, 'Máximo 240 minutos')
  .refine((value) => value % 5 === 0, 'Usa múltiplos de 5 minutos');

/** Cédula profesional (SEP): solo dígitos. */
export const licenseNumberSchema = z
  .string()
  .trim()
  .min(1, 'Requerido')
  .regex(/^\d{6,8}$/, 'Cédula de 6 a 8 dígitos');

const providerProfileFields = {
  specialty:       z.string().trim().min(1, 'Requerido').max(100, 'Máximo 100 caracteres'),
  licenseNumber:   licenseNumberSchema,
  degreeInstitution: optionalText(150),
  defaultDuration: durationSchema,
};

export const createProviderSchema = z.object({
  userId: z.string().uuid('Selecciona un usuario'),
  ...providerProfileFields,
}).strict();

export const updateProviderSchema = z.object(providerProfileFields).partial().strict()
  .refine((value) => Object.keys(value).length > 0, 'Sin cambios');

export const scheduleIntervalSchema = z.object({
  /** 0 = domingo … 6 = sábado */
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: timeOfDaySchema,
  endTime:   timeOfDaySchema,
  /** Sucursal donde atiende en este turno */
  branchId:  z.string().uuid('Selecciona una sucursal'),
  /** Consultorio fijo del turno (opcional): las citas lo heredan */
  roomId:    z.string().uuid('Consultorio inválido').nullable().optional(),
}).strict().refine((value) => value.startTime < value.endTime, {
  message: 'La hora de fin debe ser posterior a la de inicio',
  path:    ['endTime'],
});

/** Horario semanal completo de un médico: reemplaza al anterior. */
export const weeklyScheduleSchema = z.object({
  intervals: z.array(scheduleIntervalSchema).max(50, 'Demasiados horarios'),
}).strict().superRefine(({ intervals }, ctx) => {
  intervals.forEach((current, index) => {
    const overlapping = intervals.findIndex((other, otherIndex) =>
      otherIndex < index
      && other.dayOfWeek === current.dayOfWeek
      && other.startTime < current.endTime
      && current.startTime < other.endTime);
    if (overlapping !== -1) {
      ctx.addIssue({
        code:    z.ZodIssueCode.custom,
        message: 'Se empalma con otro horario del mismo día',
        path:    ['intervals', index, 'startTime'],
      });
    }
  });
});

const MAX_BLOCK_DAYS = 366;

/** Bloqueo de agenda (vacaciones, juntas…) en hora local de la clínica. */
export const createScheduleBlockSchema = z.object({
  startsAt: localDateTimeSchema,
  endsAt:   localDateTimeSchema,
  reason:   z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    z.string().trim().max(200, 'Máximo 200 caracteres').nullable().optional(),
  ),
}).strict()
  .refine((value) => value.startsAt < value.endsAt, {
    message: 'El fin debe ser posterior al inicio',
    path:    ['endsAt'],
  })
  .refine((value) => {
    const days = (Date.parse(`${value.endsAt}Z`) - Date.parse(`${value.startsAt}Z`)) / 86_400_000;
    return days <= MAX_BLOCK_DAYS;
  }, { message: 'Un bloqueo puede durar hasta un año', path: ['endsAt'] });

export const availabilityQuerySchema = z.object({
  date:      calendarDateSchema,
  duration:  durationSchema.optional(),
  /** La duración sale del servicio (que el médico debe ofrecer) */
  serviceId: z.string().uuid().optional(),
  /** Solo los turnos de esa sucursal */
  branchId:  z.string().uuid().optional(),
}).refine((query) => !(query.duration && query.serviceId), {
  message: 'Indica la duración o el servicio, no ambos', path: ['serviceId'],
});

const MAX_AVAILABILITY_DAYS = 7;

/** Disponibilidad de varios médicos (o uno) en un rango de hasta una semana: lo que pinta el calendario. */
export const availabilityRangeQuerySchema = z.object({
  from:       calendarDateSchema,
  to:         calendarDateSchema,
  providerId: z.string().uuid().optional(),
  branchId:   z.string().uuid().optional(),
})
  .refine((query) => query.from <= query.to, { message: 'Rango inválido', path: ['to'] })
  .refine((query) => (Date.parse(query.to) - Date.parse(query.from)) / 86_400_000 < MAX_AVAILABILITY_DAYS, {
    message: `Hasta ${MAX_AVAILABILITY_DAYS} días`, path: ['to'],
  });

export type CreateProviderInput      = z.infer<typeof createProviderSchema>;
export type UpdateProviderInput      = z.infer<typeof updateProviderSchema>;
export type ScheduleIntervalInput    = z.infer<typeof scheduleIntervalSchema>;
export type WeeklyScheduleInput      = z.infer<typeof weeklyScheduleSchema>;
export type CreateScheduleBlockInput = z.infer<typeof createScheduleBlockSchema>;
export type AvailabilityQuery        = z.infer<typeof availabilityQuerySchema>;
export type AvailabilityRangeQuery   = z.infer<typeof availabilityRangeQuerySchema>;
