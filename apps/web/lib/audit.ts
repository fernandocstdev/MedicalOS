import { AUDIT_ACTION_LABELS, type AuditAction, type AuditKind } from '@medicalos/types';
import { formatFolio } from './documents';
import { changedFieldsText } from './patient-changes';

interface PersonName { firstName: string; lastName: string }
export type AuditPatient = PersonName & { id: string; deleted: boolean };

export interface AuditEntry {
  id:      string;
  at:      string;
  by:      PersonName | null;
  kind:    AuditKind;
  /** null: de una consulta confidencial */
  action:  string | null;
  patient: AuditPatient | null;
  /** Persona del equipo afectada */
  subject: PersonName | null;
  folio:   number | null;
  fields:  string[];
  ip:      string | null;
}

/** `GET /audit-logs`, solo administradores. */
export interface AuditLogPage { items: AuditEntry[]; hasMore: boolean; patient: AuditPatient | null }

/** Qué se hizo. */
export function auditActionText({ action, kind }: AuditEntry): string {
  if (!action) return kind === 'READ' ? 'Vio algo de una consulta confidencial' : 'Hizo un cambio en una consulta confidencial';
  return AUDIT_ACTION_LABELS[action as AuditAction] ?? 'Otra acción';
}

/** De qué es el folio, según la acción (`charge.pay` lleva el del cobro, no el del pago). */
const FOLIO_LABELS: Record<string, string> = { charge: 'Cobro', quote: 'Presupuesto', document: 'Documento' };

/** A quién del equipo, qué folio o qué campos. */
export const auditDetailText = ({ action, subject, folio, fields }: AuditEntry) =>
  [action && folio !== null && `${FOLIO_LABELS[action.split('.')[0]] ?? 'Folio'} ${formatFolio(folio)}`, subject && `${subject.firstName} ${subject.lastName}`, action && changedFieldsText({ action, fields })].filter(Boolean).join(' · ');
