import { z } from 'zod';
import { calendarDateSchema } from './calendar-date';

/** Filtros de la bitácora. Fechas en la zona de la clínica, ambos días incluidos. */
export const auditLogQuerySchema = z.object({
  userId:    z.string().uuid().optional(),
  patientId: z.string().uuid().optional(),
  /** Los valores de `AUDIT_KINDS` de @medicalos/types (el paquete de validaciones no depende de él) */
  kind:      z.enum(['READ', 'CHANGE', 'EXPORT']).optional(),
  from:      calendarDateSchema.optional(),
  to:        calendarDateSchema.optional(),
  /** Último registro ya visto: trae los anteriores a él */
  before:    z.string().uuid().optional(),
}).strict().refine(({ from, to }) => !from || !to || from <= to, { message: 'El fin no puede ser anterior al inicio', path: ['to'] });

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
