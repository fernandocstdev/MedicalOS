import { hasRole, MEDICAL_INFO_ROLES, PATIENT_RECORD_ROLES, type UserRoleName } from './roles';

/** Tipos de archivo adjunto, en el orden en que se ofrecen. */
export const PATIENT_FILE_CATEGORIES = ['STUDY', 'XRAY', 'PHOTO', 'CLINICAL', 'CONSENT', 'IDENTIFICATION', 'INSURANCE', 'OTHER'] as const;
export type PatientFileCategoryName = (typeof PATIENT_FILE_CATEGORIES)[number];

export const PATIENT_FILE_CATEGORY_LABELS: Record<PatientFileCategoryName, string> = {
  STUDY:          'Estudio o resultado',
  XRAY:           'Radiografía o imagen de diagnóstico',
  PHOTO:          'Fotografía clínica',
  CLINICAL:       'Otro documento clínico',
  CONSENT:        'Consentimiento firmado',
  IDENTIFICATION: 'Identificación',
  INSURANCE:      'Seguro o póliza',
  OTHER:          'Otro documento administrativo',
};

/** Información médica: estos archivos solo los ve `MEDICAL_INFO_ROLES`, y son los únicos que se ligan a una consulta. */
export const CLINICAL_FILE_CATEGORIES = ['STUDY', 'XRAY', 'PHOTO', 'CLINICAL', 'CONSENT'] as const satisfies readonly PatientFileCategoryName[];

/** Los que pueden ser el resultado de una orden de estudios. */
export const STUDY_RESULT_CATEGORIES = ['STUDY', 'XRAY'] as const satisfies readonly PatientFileCategoryName[];

export const isClinicalFile = (category: PatientFileCategoryName) => (CLINICAL_FILE_CATEGORIES as readonly string[]).includes(category);

/** Categorías que puede ver un rol. Subir puede cualquiera que abra fichas: recepción escanea lo que trae el paciente. */
export function visibleFileCategories(role: UserRoleName): PatientFileCategoryName[] {
  if (hasRole(role, MEDICAL_INFO_ROLES)) return [...PATIENT_FILE_CATEGORIES];
  if (!hasRole(role, PATIENT_RECORD_ROLES)) return [];
  return PATIENT_FILE_CATEGORIES.filter((category) => !isClinicalFile(category));
}

/** Formatos que se aceptan. Sin Office: puede traer macros y el navegador no lo muestra. */
export const PHOTO_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const FILE_CONTENT_TYPES  = ['application/pdf', ...PHOTO_CONTENT_TYPES] as const;
export type FileContentType = (typeof FILE_CONTENT_TYPES)[number];

const MB = 1024 * 1024;
export const MAX_FILE_BYTES  = 20 * MB;
/** El portal la recorta antes de subirla; esto solo frena abusos */
export const MAX_PHOTO_BYTES = 2 * MB;
export const MAX_FILE_NAME   = 150;
