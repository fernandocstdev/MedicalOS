import type { EncounterExport } from './encounters';
import type { FileExport } from './files';
import type { MedicalRecord } from './medical-record';
import type { HistoryVersion } from './patient-changes';
import type { MaritalStatus, PatientTagRef } from './patients';
import {
  ARCO_DUE_SOON_BUSINESS_DAYS,
  businessDaysBetween,
  type ArcoRequestStatusName,
  type ArcoRequestTypeName,
  type QuoteStatus,
} from '@medicalos/types';

interface Person { id: string; firstName: string; lastName: string }

export interface ArcoRequest {
  id:          string;
  type:        ArcoRequestTypeName;
  status:      ArcoRequestStatusName;
  /** `AAAA-MM-DD` */
  receivedOn:  string;
  /** `AAAA-MM-DD`: fecha límite para responder */
  dueOn:       string;
  description: string;
  response:    string | null;
  resolvedAt:  string | null;
  createdAt:   string;
  patient:     Person & { deleted: boolean };
  createdBy:   Person;
  resolvedBy:  Person | null;
}

/** Lo que devuelve `GET /patients/:id/export` (derecho de acceso). */
export interface PatientExport {
  generatedAt: string;
  clinic:      { name: string; legalName: string | null };
  patient: {
    id: string; recordNumber: number; firstName: string; lastName: string; dateOfBirth: string; sex: 'MALE' | 'FEMALE' | 'OTHER';
    curp: string | null; phone: string; email: string | null;
    consentGivenAt: string | null; remindersOptOutAt: string | null; createdAt: string; updatedAt: string;
    deletedAt: string | null;
    address: string | null; occupation: string | null; maritalStatus: MaritalStatus | null;
    emergencyContact: { name: string | null; relationship: string | null; phone: string | null };
    tags: PatientTagRef[];
    /** Enlace temporal a la fotografía */
    photoUrl: string | null;
  };
  /** Información médica de la ficha, incluidas alergias y medicamentos quitados */
  medical: MedicalRecord;
  /** Versiones de los antecedentes, la más reciente primero */
  historyVersions: HistoryVersion[];
  /** Archivos adjuntos, también los quitados */
  files: FileExport[];
  /** Cuántos más hay en consultas confidenciales que quien exporta no puede leer */
  confidentialFiles: number;
  appointments: {
    startsAt: string; endsAt: string; status: string; reason: string | null;
    cancelledAt: string | null; cancellationReason: string | null;
    provider: { firstName: string; lastName: string; specialty: string };
  }[];
  /** Consultas; las confidenciales, sin contenido */
  encounters: EncounterExport[];
  quotes:  { folio: number; createdAt: string; concept: string; total: string; validUntil: string; status: Exclude<QuoteStatus, 'EXPIRED'> }[];
  charges: { folio: number; createdAt: string; concept: string; total: string; paid: string; cancelled: boolean }[];
  arcoRequests: { type: ArcoRequestTypeName; status: ArcoRequestStatusName; receivedOn: string; resolvedAt: string | null }[];
}

/** Qué hacer en MedicalOS para atender cada derecho, antes de marcar la solicitud como atendida. */
export const ARCO_TYPE_GUIDES: Record<ArcoRequestTypeName, string> = {
  ACCESS:
    'Entrega al titular una copia de sus datos: abre “Datos del paciente”, imprímela o guárdala en PDF.',
  RECTIFICATION:
    'Corrige los datos en su ficha: en “Datos”, elige “Editar”. La bitácora registra qué campos cambiaron.',
  CANCELLATION:
    'Da de baja al paciente en su ficha, al final de “Datos”. Sus datos quedan bloqueados y solo se conservan los 5 años que exige la NOM-004.',
  OPPOSITION:
    'Si se opone a recibir recordatorios o avisos, márcalo en su ficha: en “Datos”, elige “Editar”.',
  CONSENT_REVOCATION:
    'Da de baja al paciente en su ficha, al final de “Datos”, para dejar de tratar sus datos. El expediente se conserva bloqueado por la NOM-004.',
};

export type DeadlineTone = 'overdue' | 'soon' | 'ok';

/** Estado del plazo de una solicitud pendiente respecto a `today` (fecha local de la clínica). `remaining`: días hábiles que quedan. */
export function deadlineOf(dueOn: string, today: string): { tone: DeadlineTone; label: string; remaining: number } {
  const remaining = businessDaysBetween(today, dueOn);
  if (remaining < 0) return { tone: 'overdue', label: 'Vencida', remaining };
  if (remaining === 0) return { tone: 'soon', label: 'Vence hoy', remaining };
  const label = `Vence en ${remaining} ${remaining === 1 ? 'día hábil' : 'días hábiles'}`;
  return { tone: remaining <= ARCO_DUE_SOON_BUSINESS_DAYS ? 'soon' : 'ok', label, remaining };
}

export const personName = (person: Pick<Person, 'firstName' | 'lastName'>) => `${person.firstName} ${person.lastName}`;
