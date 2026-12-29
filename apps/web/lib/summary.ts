import { SUMMARY_FIELDS, type SummaryFieldName } from '@medicalos/types';
import { localDateOf } from './agenda';
import { documentText, formatFolio, type DocumentBody } from './documents';
import { diagnosisText, type EncounterNote } from './encounters';
import { HISTORY_TEXT_FIELDS, STATUS_TEXT, type MedicalRecord } from './medical-record';
import { formatDate } from './patients';

/** `GET /encounters/:id/summary-source` */
export interface SummarySource {
  /** Consultas del apartado; `encounters` trae las más recientes, la última primero */
  total:      number;
  encounters: {
    id:        string;
    date:      string;
    note:      EncounterNote;
    documents: (DocumentBody & { folio: number; issuedAt: string })[];
    studies:   { name: string; createdAt: string }[];
  }[];
}

export type SummaryValues = Record<SummaryFieldName, string>;

const MAX = Object.fromEntries(SUMMARY_FIELDS.map(({ name, max }) => [name, max])) as Record<SummaryFieldName, number>;

/** Borrador del resumen con lo que ya está en el expediente; el médico lo ajusta. `partial`: algo quedó fuera. */
export function summaryDraft({ total, encounters }: SummarySource, medical: MedicalRecord, encounterId: string, timeZone: string): { values: SummaryValues; partial: boolean } {
  let partial = total > encounters.length;

  /** Recibe lo más reciente primero y lo devuelve en orden de fecha; si no cabe todo, se queda con lo último. */
  const chronological = (field: SummaryFieldName, blocks: string[]) => {
    const kept: string[] = [];
    let length = 0;
    for (const block of blocks) {
      length += block.length + 2;
      if (length > MAX[field]) { partial = true; break; }
      kept.unshift(block);
    }
    return kept.join('\n\n');
  };
  const dated = (date: string, lines: (string | null | undefined | false)[]) => {
    const text = lines.filter(Boolean).join('\n');
    return text ? [`${formatDate(localDateOf(date, timeZone))}\n${text}`] : [];
  };
  const clip = (field: SummaryFieldName, text: string) => {
    if (text.length > MAX[field]) partial = true;
    return text.slice(0, MAX[field]);
  };

  const { history, allergies, medications, allergyStatus, medicationStatus } = medical;
  const background = [
    allergies.length > 0 ? `Alergias: ${allergies.map(({ substance }) => substance).join(', ')}` : allergyStatus === 'NONE' && STATUS_TEXT.allergies.NONE,
    medications.length > 0
      ? `Medicamentos actuales: ${medications.map(({ name, dosage }) => [name, dosage].filter(Boolean).join(' ')).join(', ')}`
      : medicationStatus === 'NONE' && STATUS_TEXT.medications.NONE,
    ...HISTORY_TEXT_FIELDS.map(([field, label]) => history?.[field] && `${label}: ${history[field]}`),
  ].filter(Boolean).join('\n');

  const current   = encounters.find(({ id }) => id === encounterId)?.note;
  const diagnoses = new Set(encounters.flatMap(({ note }) => note.diagnoses.map(diagnosisText)));

  const values: SummaryValues = {
    background:     clip('background', background),
    currentIllness: clip('currentIllness', current?.currentIllness ?? current?.reason ?? ''),
    evolution:      chronological('evolution', encounters.flatMap(({ date, note }) => dated(date, [
      note.reason && `Motivo: ${note.reason}`, note.currentIllness, note.physicalExam && `Exploración: ${note.physicalExam}`,
    ]))),
    studies:        chronological('studies', encounters.flatMap(({ date, documents, studies }) => dated(date, [
      ...documents.flatMap((item) => (item.type === 'STUDY_ORDER' ? [`Solicitados: ${item.content.items.map(({ name }) => name).join(', ')}`] : [])),
      studies.length > 0 && `Resultados en el expediente: ${studies.map(({ name }) => name).join(', ')}`,
    ]))),
    diagnoses:      clip('diagnoses', [...diagnoses].join('\n')),
    treatment:      chronological('treatment', encounters.flatMap(({ date, note, documents }) => dated(date, [
      note.plan, ...documents.flatMap((item) => (item.type === 'PRESCRIPTION' ? [`Receta ${formatFolio(item.folio)}:\n${documentText(item)}`] : [])),
    ]))),
    prognosis:      clip('prognosis', encounters.find(({ note }) => note.prognosis)?.note.prognosis ?? ''),
  };
  return { values, partial };
}
