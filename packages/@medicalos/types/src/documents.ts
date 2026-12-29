/** Documentos que se emiten desde una consulta, en el orden en que se ofrecen. */
export const DOCUMENT_TYPES = ['PRESCRIPTION', 'STUDY_ORDER', 'INSTRUCTIONS', 'CERTIFICATE', 'REST_NOTE', 'ATTENDANCE', 'CONSENT', 'SUMMARY'] as const;

export type DocumentTypeName = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_TYPE_LABELS: Record<DocumentTypeName, string> = {
  PRESCRIPTION: 'Receta',
  STUDY_ORDER:  'Orden de estudios',
  INSTRUCTIONS: 'Indicaciones',
  CERTIFICATE:  'Certificado médico',
  REST_NOTE:    'Constancia de reposo',
  ATTENDANCE:   'Constancia de asistencia',
  CONSENT:      'Consentimiento informado',
  SUMMARY:      'Resumen clínico',
};

/** Textos de un consentimiento, en el orden en que se capturan e imprimen. Lo mínimo de la NOM-004 (10.1.1) más las alternativas. */
export const CONSENT_FIELDS = [
  { name: 'procedure',     label: 'Procedimiento que se autoriza', max: 2000, optional: false },
  { name: 'risks',         label: 'Riesgos',                       max: 5000, optional: false },
  { name: 'benefits',      label: 'Beneficios esperados',          max: 3000, optional: false },
  { name: 'alternatives',  label: 'Alternativas',                  max: 3000, optional: true },
  { name: 'authorization', label: 'Declaración y autorización',    max: 2000, optional: false },
] as const;
export type ConsentFieldName = (typeof CONSENT_FIELDS)[number]['name'];

/**
 * Apartados de un resumen clínico, en el orden en que se capturan e imprimen. Los obligatorios son los mínimos de la
 * NOM-004 (4.10): si no hubo estudios, por ejemplo, se escribe que no los hubo.
 */
export const SUMMARY_FIELDS = [
  { name: 'background',     label: 'Antecedentes de importancia',         max: 5000,  optional: true },
  { name: 'currentIllness', label: 'Padecimiento actual',                 max: 5000,  optional: false },
  { name: 'evolution',      label: 'Evolución',                           max: 15000, optional: false },
  { name: 'studies',        label: 'Estudios de laboratorio y gabinete',  max: 5000,  optional: false },
  { name: 'diagnoses',      label: 'Diagnósticos',                        max: 5000,  optional: false },
  { name: 'treatment',      label: 'Tratamientos',                        max: 10000, optional: false },
  { name: 'prognosis',      label: 'Pronóstico',                          max: 2000,  optional: false },
] as const;
export type SummaryFieldName = (typeof SUMMARY_FIELDS)[number]['name'];

/** Punto de partida; cada clínica lo ajusta con su asesor legal. La norma exige autorizar la atención de contingencias. */
export const DEFAULT_CONSENT_AUTHORIZATION =
  'Me explicaron con palabras claras el procedimiento, sus riesgos, sus beneficios y las alternativas, y pude hacer preguntas. '
  + 'Acepto que se realice y autorizo al personal de salud a atender las contingencias y urgencias que deriven de él. '
  + 'Sé que puedo retirar este consentimiento antes de que se realice.';
