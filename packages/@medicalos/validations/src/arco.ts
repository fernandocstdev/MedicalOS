import { z } from 'zod';
import { calendarDateSchema } from './calendar-date';

const text = (max: number, required: string) =>
  z.string({ required_error: required }).trim().min(1, required).max(max, `Máximo ${max} caracteres`);

export const arcoRequestTypeSchema = z.enum(
  ['ACCESS', 'RECTIFICATION', 'CANCELLATION', 'OPPOSITION', 'CONSENT_REVOCATION'],
  { errorMap: () => ({ message: 'Selecciona el derecho que ejerce' }) },
);

/** Registrar una solicitud recibida. La API calcula la fecha límite y rechaza fechas futuras. */
export const createArcoRequestSchema = z.object({
  patientId:   z.string().uuid('Selecciona un paciente'),
  type:        arcoRequestTypeSchema,
  receivedOn:  calendarDateSchema,
  description: text(2000, 'Describe lo que solicita'),
}).strict();

/** Resolver: atendida (procedente) o improcedente, siempre con la respuesta que se dio. */
export const resolveArcoRequestSchema = z.object({
  status:   z.enum(['COMPLETED', 'DENIED'], { errorMap: () => ({ message: 'Indica si se atendió o es improcedente' }) }),
  response: text(2000, 'Escribe la respuesta que se dio al titular'),
}).strict();

export const listArcoRequestsQuerySchema = z.object({
  status:    z.enum(['PENDING', 'COMPLETED', 'DENIED']).optional(),
  patientId: z.string().uuid().optional(),
}).strict();

export type CreateArcoRequestInput   = z.infer<typeof createArcoRequestSchema>;
export type ResolveArcoRequestInput  = z.infer<typeof resolveArcoRequestSchema>;
export type ListArcoRequestsQuery    = z.infer<typeof listArcoRequestsQuerySchema>;
