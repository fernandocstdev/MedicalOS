/** Documentos que se emiten desde una consulta, en el orden en que se ofrecen. */
export const DOCUMENT_TYPES = ['PRESCRIPTION', 'STUDY_ORDER', 'INSTRUCTIONS', 'CERTIFICATE', 'REST_NOTE', 'ATTENDANCE'] as const;

export type DocumentTypeName = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_TYPE_LABELS: Record<DocumentTypeName, string> = {
  PRESCRIPTION: 'Receta',
  STUDY_ORDER:  'Orden de estudios',
  INSTRUCTIONS: 'Indicaciones',
  CERTIFICATE:  'Certificado médico',
  REST_NOTE:    'Constancia de reposo',
  ATTENDANCE:   'Constancia de asistencia',
};
