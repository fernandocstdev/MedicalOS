import { CLINIC_TIME_ZONES, REMINDER_HOURS_OPTIONS, type ClinicTimeZone } from '@medicalos/types';
import { z } from 'zod';
import { phoneSchema } from './patient';

const required = (max: number) => z.string().trim().min(1, 'Requerido').max(max, `Máximo ${max} caracteres`);

/** Datos del responsable que el administrador captura para publicar el aviso de privacidad. */
export const privacyNoticeSettingsSchema = z.object({
  legalName:      required(200),
  privacyAddress: required(500),
  privacyEmail:   z.string().trim().toLowerCase().min(1, 'Requerido').email('Correo inválido').max(320),
  privacyPhone:   z.preprocess((value) => (value === '' ? null : value), phoneSchema.nullable().optional()),
}).strict();

export type PrivacyNoticeSettingsInput = z.infer<typeof privacyNoticeSettingsSchema>;

const TIME_ZONES = CLINIC_TIME_ZONES.map(({ value }) => value) as [ClinicTimeZone, ...ClinicTimeZone[]];

/** Datos generales de la clínica: hoy, su zona horaria. */
export const clinicSettingsSchema = z.object({
  timezone: z.enum(TIME_ZONES, { error: 'Selecciona la zona horaria' }),
}).strict();

export type ClinicSettingsInput = z.infer<typeof clinicSettingsSchema>;

/** Recordatorios de citas por correo. */
export const reminderSettingsSchema = z.object({
  enabled:     z.boolean(),
  hoursBefore: z.union(REMINDER_HOURS_OPTIONS.map((hours) => z.literal(hours)), { error: 'Selecciona la anticipación' }),
}).strict();

export type ReminderSettingsInput = z.infer<typeof reminderSettingsSchema>;
