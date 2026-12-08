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
