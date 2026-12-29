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

const MAX_STUDIES = 30;
export const studyItemSchema = z.object({
  name:  required(200, 'Escribe el estudio'),
  notes: optionalText(300),
}).strict();

const textContent = z.object({ body: required(5000, 'Escribe el contenido') }).strict();

const consentText = {
  title:         required(120, 'Escribe el título').transform((value) => value.replace(/\s+/g, ' ')),
  procedure:     required(2000, 'Describe el procedimiento'),
  risks:         required(5000, 'Escribe los riesgos'),
  benefits:      required(3000, 'Escribe los beneficios'),
  alternatives:  optionalText(3000),
  authorization: required(2000, 'Escribe la autorización'),
};

/** Texto de consentimiento de la clínica. */
export const consentTemplateSchema = z.object(consentText).strict();

/** Contenido de cada tipo de documento; se guarda en `clinical_documents.content`. */
export const DOCUMENT_CONTENT_SCHEMAS = {
  PRESCRIPTION: z.object({
    items: z.array(prescriptionItemSchema).min(1, 'Agrega al menos un medicamento').max(20, 'Máximo 20 medicamentos'),
    notes: optionalText(2000),
  }).strict(),
  STUDY_ORDER: z.object({
    items: z.array(studyItemSchema).min(1, 'Agrega al menos un estudio').max(MAX_STUDIES, `Máximo ${MAX_STUDIES} estudios`),
    notes: optionalText(2000),
  }).strict(),
  INSTRUCTIONS: textContent,
  CERTIFICATE:  textContent,
  REST_NOTE: z.object({
    startDate: calendarDateSchema,
    days:      z.number({ error: 'Escribe un número' }).int('Número entero').min(1, 'Entre 1 y 180 días').max(180, 'Entre 1 y 180 días'),
    body:      required(5000, 'Escribe el contenido'),
  }).strict(),
  ATTENDANCE: textContent,
  CONSENT: z.object({
    ...consentText,
    /** Quien firma por el paciente (menor de edad o que no puede hacerlo); sin él, firma el paciente */
    representative: z.object({ name: required(200, 'Escribe el nombre'), relationship: required(60, 'Escribe el parentesco') }).strict().nullable().default(null),
  }).strict(),
  /** Los mismos apartados y largos que `SUMMARY_FIELDS` de @medicalos/types */
  SUMMARY: z.object({
    background:     optionalText(5000),
    currentIllness: required(5000, 'Escribe el padecimiento actual'),
    evolution:      required(15000, 'Escribe la evolución'),
    studies:        required(5000, 'Escribe los estudios, o que no los hubo'),
    diagnoses:      required(5000, 'Escribe los diagnósticos'),
    treatment:      required(10000, 'Escribe los tratamientos'),
    prognosis:      required(2000, 'Escribe el pronóstico'),
  }).strict(),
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
  z.object({ type: z.literal('CONSENT'),      content: DOCUMENT_CONTENT_SCHEMAS.CONSENT,      branchId }).strict(),
  z.object({ type: z.literal('SUMMARY'),      content: DOCUMENT_CONTENT_SCHEMAS.SUMMARY,      branchId }).strict(),
]);

/** Hoja imprimible de una consulta: con qué domicilio, si la consulta no tiene sucursal y hay varias. */
export const encounterSheetQuerySchema = z.object({ branchId }).strict();

export const cancelDocumentSchema = z.object({ reason: required(300, 'Escribe el motivo') }).strict();

/** Archivo del paciente que es la versión firmada del consentimiento. */
export const signedFileSchema = z.object({ fileId: z.string().uuid() }).strict();

/** Archivo del paciente con resultados de una orden, y cuáles de sus estudios trae (su lugar en `items`, desde 0). */
export const studyResultSchema = z.object({
  fileId: z.string().uuid(),
  items:  z.array(z.number().int().min(0).max(MAX_STUDIES - 1)).min(1, 'Marca los estudios que trae el archivo').max(MAX_STUDIES),
}).strict();

/** Órdenes pendientes: todas las propias o solo las de un paciente. */
export const pendingStudiesQuerySchema = z.object({ patientId: z.string().uuid().optional() }).strict();

export type StudyResultInput     = z.infer<typeof studyResultSchema>;
export type PendingStudiesQuery  = z.infer<typeof pendingStudiesQuerySchema>;
export type ConsentTemplateInput = z.infer<typeof consentTemplateSchema>;
export type SignedFileInput      = z.infer<typeof signedFileSchema>;
export type EncounterSheetQuery = z.infer<typeof encounterSheetQuerySchema>;
export type IssueDocumentInput  = z.infer<typeof issueDocumentSchema>;
export type CancelDocumentInput = z.infer<typeof cancelDocumentSchema>;
