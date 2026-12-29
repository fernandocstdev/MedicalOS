import { z } from 'zod';
import { optionalText } from './patient';

/** Consulta con cita, o del paciente que llegó sin cita. */
export const openEncounterSchema = z.union([
  z.object({ appointmentId: z.string().uuid() }).strict(),
  z.object({ patientId: z.string().uuid() }).strict(),
]);

/** Rangos aceptados por signo vital; los mismos que el `CHECK vital_signs_ranges_check`. */
export const VITAL_RANGES = {
  weightKg:        { label: 'Peso',                   unit: 'kg',    min: 0.3, max: 500,  decimals: 2 },
  heightCm:        { label: 'Talla',                  unit: 'cm',    min: 20,  max: 260,  decimals: 1 },
  systolic:        { label: 'Presión sistólica',      unit: 'mmHg',  min: 40,  max: 300,  decimals: 0 },
  diastolic:       { label: 'Presión diastólica',     unit: 'mmHg',  min: 20,  max: 200,  decimals: 0 },
  heartRate:       { label: 'Frecuencia cardiaca',    unit: 'lpm',   min: 20,  max: 300,  decimals: 0 },
  respiratoryRate: { label: 'Frecuencia respiratoria', unit: 'rpm',  min: 4,   max: 120,  decimals: 0 },
  temperatureC:    { label: 'Temperatura',            unit: '°C',    min: 30,  max: 45,   decimals: 1 },
  spo2:            { label: 'Saturación de oxígeno',  unit: '%',     min: 30,  max: 100,  decimals: 0 },
  glucose:         { label: 'Glucosa capilar',        unit: 'mg/dL', min: 10,  max: 1000, decimals: 0 },
} as const;

export type VitalName = keyof typeof VITAL_RANGES;
export const VITAL_NAMES = Object.keys(VITAL_RANGES) as VitalName[];

const vital = (name: VitalName) => {
  const { min, max, decimals, unit } = VITAL_RANGES[name];
  const range = `Entre ${min} y ${max} ${unit}`;
  return z.preprocess(
    (value) => (typeof value === 'string' ? (value.trim() === '' ? null : Number(value.trim().replace(',', '.'))) : value),
    z.number({ error: 'Escribe un número' }).min(min, range).max(max, range)
      .refine((value) => Math.abs(value * 10 ** decimals - Math.round(value * 10 ** decimals)) < 1e-6,
        decimals === 0 ? 'Número entero' : `Hasta ${decimals} ${decimals === 1 ? 'decimal' : 'decimales'}`)
      .nullable().optional(),
  );
};

export const createVitalSignsSchema = z.object({
  weightKg:        vital('weightKg'),
  heightCm:        vital('heightCm'),
  systolic:        vital('systolic'),
  diastolic:       vital('diastolic'),
  heartRate:       vital('heartRate'),
  respiratoryRate: vital('respiratoryRate'),
  temperatureC:    vital('temperatureC'),
  spo2:            vital('spo2'),
  glucose:         vital('glucose'),
}).strict().superRefine((value, ctx) => {
  const issue = (path: VitalName, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
  if (Object.values(value).every((item) => item == null)) issue('weightKg', 'Captura al menos un dato');
  if (value.systolic != null && value.diastolic == null) issue('diastolic', 'Falta la diastólica');
  if (value.diastolic != null && value.systolic == null) issue('systolic', 'Falta la sistólica');
  if (value.systolic != null && value.diastolic != null && value.systolic <= value.diastolic) {
    issue('systolic', 'Debe ser mayor que la diastólica');
  }
});

/** Código CIE-10: `J069` o `J06.9`; se guarda en mayúsculas y con punto. No se compara con el catálogo oficial. */
const cie10Code = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value;
    const code = value.trim().toUpperCase().replace('.', '');
    if (code === '') return null;
    return code.length > 3 ? `${code.slice(0, 3)}.${code.slice(3)}` : code;
  },
  z.string().regex(/^[A-Z]\d{2}(\.[\dX]{1,2})?$/, 'Código CIE-10 inválido').nullable().optional(),
);

export const diagnosisSchema = z.object({
  cie10Code,
  description: z.string().trim().min(1, 'Escribe el diagnóstico').max(300, 'Máximo 300 caracteres'),
  isPrimary:   z.boolean(),
}).strict();

/** Nota de la consulta: se guarda lo que se envía. `diagnoses` reemplaza la lista completa. */
export const updateEncounterSchema = z.object({
  reason:         optionalText(500),
  currentIllness: optionalText(5000),
  physicalExam:   optionalText(5000),
  prognosis:      optionalText(1000),
  plan:           optionalText(5000),
  diagnoses:      z.array(diagnosisSchema).max(20, 'Máximo 20 diagnósticos')
    .refine((items) => items.filter((item) => item.isPrimary).length <= 1, 'Solo un diagnóstico principal').optional(),
  /** Campos del formulario de la especialidad que cambiaron. La API los valida con su versión (`formChangesSchema`) */
  form:           z.record(z.string().max(50), z.unknown()).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'Sin cambios');

export const createAddendumSchema = z.object({
  reason:  z.string().trim().min(1, 'Escribe el motivo').max(300, 'Máximo 300 caracteres'),
  content: z.string().trim().min(1, 'Escribe la corrección').max(5000, 'Máximo 5000 caracteres'),
}).strict();

/** Campos de la nota que lleva una plantilla. El motivo no: es de cada consulta. */
export const NOTE_TEMPLATE_FIELDS = ['currentIllness', 'physicalExam', 'plan', 'prognosis'] as const;

/** Plantilla de nota completa: guardar otra vez reemplaza todos sus textos. */
export const noteTemplateSchema = z.object({
  name:           z.string().trim().min(1, 'Escribe el nombre').max(60, 'Máximo 60 caracteres').transform((value) => value.replace(/\s+/g, ' ')),
  currentIllness: optionalText(5000),
  physicalExam:   optionalText(5000),
  plan:           optionalText(5000),
  prognosis:      optionalText(1000),
}).strict().refine((value) => NOTE_TEMPLATE_FIELDS.some((field) => value[field]), 'Elige al menos un texto');

export type NoteTemplateInput     = z.infer<typeof noteTemplateSchema>;
export type OpenEncounterInput    = z.infer<typeof openEncounterSchema>;
export type CreateVitalSignsInput = z.infer<typeof createVitalSignsSchema>;
export type UpdateEncounterInput  = z.infer<typeof updateEncounterSchema>;
export type CreateAddendumInput   = z.infer<typeof createAddendumSchema>;
