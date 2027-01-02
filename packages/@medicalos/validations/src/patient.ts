import { z } from 'zod';
import { calendarDateSchema } from './calendar-date';

/** CURP: 4 letras, fecha AAMMDD, sexo H/M/X, entidad (2), 3 consonantes, homoclave y dígito. */
export const CURP_PATTERN = /^[A-Z]{4}\d{6}[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z\d]\d$/;

const trimmed = (max: number) => z.string().trim().min(1, 'Requerido').max(max);

/** Teléfono mexicano: se aceptan espacios, guiones y +52; se guarda como 10 dígitos. */
export const phoneSchema = z
  .string()
  .min(1, 'Requerido')
  .transform((value) => value.replace(/[\s\-().]/g, '').replace(/^\+?52/, ''))
  .pipe(z.string().regex(/^\d{10}$/, 'Teléfono de 10 dígitos'));

/** Fecha de calendario `AAAA-MM-DD`, no futura ni anterior a 1900. */
export const dateOfBirthSchema = z
  .string()
  .min(1, 'Requerido')
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato AAAA-MM-DD')
  // pipe: las reglas de fecha solo corren si el formato ya es válido (un mensaje por error)
  .pipe(z.string()
    .refine((value) => {
      const date = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
    }, 'Fecha inválida')
    .refine((value) => value >= '1900-01-01', 'Fecha anterior a 1900')
    .refine((value) => value <= new Date().toISOString().slice(0, 10), 'La fecha no puede ser futura'));

export const sexSchema = z.enum(['MALE', 'FEMALE', 'OTHER'], {
  error: 'Selecciona una opción',
});

const optionalEmpty = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? null : value), schema.nullable().optional());

/** Texto opcional: vacío o solo espacios se guarda como null. */
export const optionalText = (max: number) => optionalEmpty(
  z.string().trim().max(max, `Máximo ${max} caracteres`).transform((value) => value || null),
);

export const maritalStatusSchema = z.enum(['SINGLE', 'MARRIED', 'COHABITING', 'DIVORCED', 'WIDOWED'], {
  error: 'Selecciona una opción',
});

const patientFields = {
  firstName:   trimmed(100),
  lastName:    trimmed(100),
  dateOfBirth: dateOfBirthSchema,
  sex:         sexSchema,
  curp:        optionalEmpty(
    z.string().trim().toUpperCase().regex(CURP_PATTERN, 'CURP inválida'),
  ),
  phone:       phoneSchema,
  email:       optionalEmpty(z.string().trim().toLowerCase().email('Correo inválido').max(320)),
  /** Oposición a recibir recordatorios y avisos (LFPDPPP). La API guarda desde cuándo. */
  remindersOptOut: z.boolean().optional(),
  address:         optionalText(300),
  occupation:      optionalText(100),
  maritalStatus:   optionalEmpty(maritalStatusSchema),
  emergencyContactName:         optionalText(200),
  emergencyContactRelationship: optionalText(50),
  emergencyContactPhone:        optionalEmpty(phoneSchema),
};

const MAX_TAGS = 20;

export const createPatientSchema = z.object({
  ...patientFields,
  /** Aviso de privacidad (LFPDPPP): sin consentimiento no se registra al paciente. */
  privacyConsent: z.literal(true, {
    error: 'Se requiere el consentimiento del aviso de privacidad',
  }),
  /** Pacientes parecidos que ya se revisaron y no son la misma persona (ver `POSSIBLE_DUPLICATE`) */
  ignoreDuplicates: z.array(z.string().uuid()).max(50).optional(),
}).strict();

export const updatePatientSchema = z.object({
  ...patientFields,
  /** Reemplaza las etiquetas del paciente */
  tagIds: z.array(z.string().uuid()).max(MAX_TAGS, `Máximo ${MAX_TAGS} etiquetas`),
}).partial().strict()
  .refine((value) => Object.keys(value).length > 0, 'Sin cambios');

export const listPatientsQuerySchema = z.object({
  q:        z.string().trim().max(100).optional(),
  page:     z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sex:      sexSchema.optional(),
  tagId:    z.string().uuid().optional(),
  /** Fecha de registro, en la zona de la clínica; ambos días incluidos */
  registeredFrom: calendarDateSchema.optional(),
  registeredTo:   calendarDateSchema.optional(),
}).refine(({ registeredFrom, registeredTo }) => !registeredFrom || !registeredTo || registeredFrom <= registeredTo, {
  message: 'El fin no puede ser anterior al inicio', path: ['registeredTo'],
});

/** Etiqueta de la clínica (catálogo). */
const tagNameSchema  = z.string().trim().min(1, 'Escribe el nombre').max(40, 'Máximo 40 caracteres').transform((value) => value.replace(/\s+/g, ' '));
/** Los mismos que `PATIENT_TAG_COLORS` de @medicalos/types */
const tagColorSchema = z.enum(['GRAY', 'BLUE', 'TEAL', 'GREEN', 'YELLOW', 'ORANGE', 'RED', 'PINK', 'PURPLE'], { message: 'Elige un color' });
export const patientTagSchema = z.object({ name: tagNameSchema, color: tagColorSchema.default('GRAY') }).strict();
/** Solo cambia lo que se envía. */
export const updatePatientTagSchema = z.object({ name: tagNameSchema.optional(), color: tagColorSchema.optional() }).strict();

export type CreatePatientInput = z.infer<typeof createPatientSchema>;
export type UpdatePatientInput = z.infer<typeof updatePatientSchema>;
export type PatientTagInput    = z.infer<typeof patientTagSchema>;
export type UpdatePatientTagInput = z.infer<typeof updatePatientTagSchema>;
export type ListPatientsQuery  = z.infer<typeof listPatientsQuerySchema>;
