import { z } from 'zod';
import { calendarDateSchema } from './calendar-date';
import { optionalText } from './patient';

const required = (max: number, message = 'Requerido') => z.string().trim().min(1, message).max(max, `Máximo ${max} caracteres`);

export const prescriptionItemSchema = z.object({
  /** Denominación genérica; la comercial, si se quiere, entre paréntesis */
  name:         required(200, 'Escribe el medicamento'),
  presentation: optionalText(150),
  dose:         required(100),
  route:        required(50),
  frequency:    required(100),
  duration:     required(100),
}).strict();

export const studyItemSchema = z.object({
  name:  required(200, 'Escribe el estudio'),
  notes: optionalText(300),
}).strict();

const textContent = z.object({ body: required(5000, 'Escribe el contenido') }).strict();

/** Contenido de cada tipo de documento; se guarda en `clinical_documents.content`. */
export const DOCUMENT_CONTENT_SCHEMAS = {
  PRESCRIPTION: z.object({
    items: z.array(prescriptionItemSchema).min(1, 'Agrega al menos un medicamento').max(20, 'Máximo 20 medicamentos'),
    notes: optionalText(2000),
  }).strict(),
  STUDY_ORDER: z.object({
    items: z.array(studyItemSchema).min(1, 'Agrega al menos un estudio').max(30, 'Máximo 30 estudios'),
    notes: optionalText(2000),
  }).strict(),
  INSTRUCTIONS: textContent,
  CERTIFICATE:  textContent,
  REST_NOTE: z.object({
    startDate: calendarDateSchema,
    days:      z.number({ invalid_type_error: 'Escribe un número' }).int('Número entero').min(1, 'Entre 1 y 180 días').max(180, 'Entre 1 y 180 días'),
    body:      required(5000, 'Escribe el contenido'),
  }).strict(),
  ATTENDANCE: textContent,
} as const;

/** Sucursal cuyo domicilio se imprime; sin ella, la de la consulta. */
const branchId = z.string().uuid('Selecciona una sucursal').optional();

export const issueDocumentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('PRESCRIPTION'), content: DOCUMENT_CONTENT_SCHEMAS.PRESCRIPTION, branchId }).strict(),
  z.object({ type: z.literal('STUDY_ORDER'),  content: DOCUMENT_CONTENT_SCHEMAS.STUDY_ORDER,  branchId }).strict(),
  z.object({ type: z.literal('INSTRUCTIONS'), content: DOCUMENT_CONTENT_SCHEMAS.INSTRUCTIONS, branchId }).strict(),
  z.object({ type: z.literal('CERTIFICATE'),  content: DOCUMENT_CONTENT_SCHEMAS.CERTIFICATE,  branchId }).strict(),
  z.object({ type: z.literal('REST_NOTE'),    content: DOCUMENT_CONTENT_SCHEMAS.REST_NOTE,    branchId }).strict(),
  z.object({ type: z.literal('ATTENDANCE'),   content: DOCUMENT_CONTENT_SCHEMAS.ATTENDANCE,   branchId }).strict(),
]);

export const cancelDocumentSchema = z.object({ reason: required(300, 'Escribe el motivo') }).strict();

export type IssueDocumentInput  = z.infer<typeof issueDocumentSchema>;
export type CancelDocumentInput = z.infer<typeof cancelDocumentSchema>;
