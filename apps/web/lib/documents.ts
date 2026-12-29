import { CONSENT_FIELDS, SUMMARY_FIELDS, type ConsentFieldName, type DocumentTypeName, type SummaryFieldName } from '@medicalos/types';
import { ageText, type Sex } from './patients';

type PersonName = { firstName: string; lastName: string };

/** Cada elemento de `GET /patients/:id/documents` y `GET /encounters/:id/documents`. */
export interface DocumentSummary {
  id:          string;
  encounterId: string;
  type:        DocumentTypeName;
  /** Título propio; solo los consentimientos */
  title:       string | null;
  /** Solo en consentimientos vigentes */
  signature:   'PENDING' | 'SIGNED' | null;
  /** Solo en órdenes de estudios vigentes: cuántos se pidieron, cuántos siguen sin resultado y si ya no se esperan */
  studies:     { total: number; missing: number; closed: boolean } | null;
  folio:       number;
  issuedAt:    string;
  provider:    PersonName;
  cancelledAt: string | null;
}

export interface PrescriptionItem { name: string; presentation?: string | null; dose: string; route: string; frequency: string; duration: string }
export interface StudyItem { name: string; notes?: string | null }

export type ConsentText = { title: string } & Record<Exclude<ConsentFieldName, 'alternatives'>, string> & { alternatives?: string | null };
/** Cada elemento de `GET /consent-templates` */
export type ConsentTemplate = ConsentText & { id: string };
export type ConsentContent = ConsentText & { representative: { name: string; relationship: string } | null };

export type DocumentBody =
  | { type: 'PRESCRIPTION'; content: { items: PrescriptionItem[]; notes?: string | null } }
  | { type: 'STUDY_ORDER'; content: { items: StudyItem[]; notes?: string | null } }
  | { type: 'REST_NOTE'; content: { startDate: string; days: number; body: string } }
  | { type: 'CONSENT'; content: ConsentContent }
  | { type: 'SUMMARY'; content: Record<Exclude<SummaryFieldName, 'background'>, string> & { background?: string | null } }
  | { type: 'INSTRUCTIONS' | 'CERTIFICATE' | 'ATTENDANCE'; content: { body: string } };

/** `GET /documents/:id` */
export type ClinicalDocument = Omit<DocumentSummary, 'type'> & DocumentBody & {
  patientId:    string;
  letterhead: {
    clinicName: string;
    /** Enlace temporal al logotipo con que se emitió */
    logoUrl:    string | null;
    branch:     { name: string; address: string | null; phone: string | null };
    provider:   PersonName & { specialty: string; licenseNumber: string; degreeInstitution: string | null };
    patient:    PersonName & { dateOfBirth: string; sex: Sex; recordNumber?: number };
  };
  cancelReason: string | null;
  cancelledBy:  PersonName | null;
  canCancel:    boolean;
  signedFile:   { id: string; name: string; createdAt: string; uploadedBy: PersonName } | null;
  canSetSignedFile: boolean;
  /** Resultados de una orden de estudios; `items` son los estudios que trae, por su lugar en la orden */
  followUp: {
    results:    { id: string; name: string; createdAt: string; uploadedBy: PersonName; items: number[] }[];
    closure:    { reason: string; closedAt: string; closedBy: PersonName } | null;
    candidates: { id: string; name: string }[];
    canEdit:    boolean;
  } | null;
};

/** Cada elemento de `GET /study-orders/pending`, la más antigua primero */
export interface PendingStudyOrder {
  id:          string;
  encounterId: string;
  folio:       number;
  issuedAt:    string;
  patient:     PersonName & { id: string };
  /** Los estudios que faltan */
  missing:     string[];
}

export const formatFolio = (folio: number) => String(folio).padStart(5, '0');

/** Edad al emitir el documento, no la de hoy. */
export const ageAt = (dateOfBirth: string, iso: string) => ageText(dateOfBirth, new Date(iso));

/** `500 mg · Oral · Cada 8 h · 3 días` */
export const doseText = ({ dose, route, frequency, duration }: PrescriptionItem) => [dose, route, frequency, duration].filter(Boolean).join(' · ');

/** Contenido en una línea, para la copia ARCO. */
export function documentText({ type, content }: DocumentBody): string {
  switch (type) {
    case 'PRESCRIPTION':
      return [...content.items.map((item) => `${[item.name, item.presentation].filter(Boolean).join(', ')}: ${doseText(item)}`), content.notes].filter(Boolean).join('\n');
    case 'STUDY_ORDER':
      return [...content.items.map((item) => [item.name, item.notes].filter(Boolean).join(': ')), content.notes].filter(Boolean).join('\n');
    case 'REST_NOTE':
      return `${content.days} ${content.days === 1 ? 'día' : 'días'} desde el ${content.startDate}\n${content.body}`;
    case 'CONSENT':
      return [
        content.title, ...CONSENT_FIELDS.flatMap(({ name, label }) => (content[name] ? [`${label}: ${content[name]}`] : [])),
        content.representative && `Firma por el paciente: ${content.representative.name} (${content.representative.relationship})`,
      ].filter(Boolean).join('\n');
    case 'SUMMARY':
      return SUMMARY_FIELDS.flatMap(({ name, label }) => (content[name] ? [`${label}: ${content[name]}`] : [])).join('\n');
    default:
      return content.body;
  }
}
