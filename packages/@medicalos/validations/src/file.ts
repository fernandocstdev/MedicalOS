import { z } from 'zod';
import { ALL_TEETH, FILE_CONTENT_TYPES, isClinicalFile, MAX_FILE_BYTES, MAX_FILE_NAME, PATIENT_FILE_CATEGORIES } from '@medicalos/types';

/** Pedir un enlace para subir un archivo. Lo declarado se comprueba contra el contenido al registrarlo. */
export const fileUploadSchema = z.object({
  contentType: z.enum(FILE_CONTENT_TYPES, { error: 'Solo se aceptan PDF, JPG, PNG o WebP' }),
  size:        z.number().int().min(1, 'El archivo está vacío').max(MAX_FILE_BYTES, `Máximo ${MAX_FILE_BYTES / 1024 / 1024} MB`),
}).strict();

const uploadId = z.string().uuid();
const encounterId = z.string().uuid();
const tooth = z.number().int().refine((value) => ALL_TEETH.includes(value), 'Pieza inválida');

/** Registrar como adjunto un archivo ya subido. */
export const patientFileSchema = z.object({
  uploadId,
  category: z.enum(PATIENT_FILE_CATEGORIES, { error: 'Selecciona el tipo' }),
  name:     z.string()
    // Sin caracteres de control: el nombre viaja en el encabezado de la descarga
    .transform((value) => value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(1, 'Escribe el nombre').max(MAX_FILE_NAME, `Máximo ${MAX_FILE_NAME} caracteres`)),
  /** Consulta a la que pertenece */
  encounterId: encounterId.optional(),
  tooth:       tooth.optional(),
}).strict()
  .refine((file) => !file.encounterId || isClinicalFile(file.category), { error: 'Los documentos administrativos van en la ficha, no en una consulta', path: ['category'] })
  .refine((file) => file.tooth === undefined || file.encounterId !== undefined, { error: 'La pieza solo va en un archivo de una consulta', path: ['tooth'] });

/** Ligar un archivo de la ficha a una consulta, o sacarlo de ella (`null`). */
export const filePlacementSchema = z.object({ encounterId: encounterId.nullable(), tooth: tooth.nullable().default(null) }).strict()
  .refine((file) => file.tooth === null || file.encounterId !== null, { error: 'La pieza solo va en un archivo de una consulta', path: ['tooth'] });

/** Usar como fotografía una imagen ya subida. */
export const patientPhotoSchema = z.object({ uploadId }).strict();

/** Usar como logotipo de la clínica una imagen ya subida. */
export const clinicLogoSchema = z.object({ uploadId }).strict();

export const fileLinkQuerySchema = z.object({
  /** `1` para descargar en vez de abrir en el navegador */
  download: z.enum(['0', '1']).default('0').transform((value) => value === '1'),
});

export type FileUploadInput   = z.infer<typeof fileUploadSchema>;
export type PatientFileInput  = z.infer<typeof patientFileSchema>;
export type FilePlacementInput = z.infer<typeof filePlacementSchema>;
export type PatientPhotoInput = z.infer<typeof patientPhotoSchema>;
export type ClinicLogoInput   = z.infer<typeof clinicLogoSchema>;
export type FileLinkQuery     = z.infer<typeof fileLinkQuerySchema>;
