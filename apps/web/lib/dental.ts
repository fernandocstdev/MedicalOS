import {
  conditionText, DENTAL_CONDITIONS, dentalStatusLabel, isPrimary,
  type DentalCondition, type DentalStatus, type ToothSurface,
} from '@medicalos/types';

/** Un registro del odontograma: hallazgo o tratamiento de una pieza. */
export interface DentalEntry {
  id:          string;
  tooth:       number;
  surface:     ToothSurface | null;
  condition:   DentalCondition;
  status:      DentalStatus;
  note:        string | null;
  recordedAt:  string;
  recordedBy:  { firstName: string; lastName: string };
  encounterId: string;
  /** Cuándo dejó de aplicar; `null` si sigue vigente */
  closedAt:    string | null;
  /** Lo reemplazó otro registro; si no, se cerró a mano */
  replaced:    boolean;
}

/** `closed`: lo que dejó de aplicar en esa consulta. */
export interface DentalChartData { entries: DentalEntry[]; closed: DentalEntry[] }

/** Cómo se ve: por atender (`FINDING`), por hacer (`PLANNED`) o tratamiento que ya tiene (`PRESENT`). */
export type Tone = 'FINDING' | 'PLANNED' | 'PRESENT';
export const toneOf = ({ condition, status }: Pick<DentalEntry, 'condition' | 'status'>): Tone =>
  (status === 'PLANNED' ? 'PLANNED' : DENTAL_CONDITIONS[condition].kind === 'FINDING' ? 'FINDING' : 'PRESENT');

/** `Obturación mesial, oclusal · Por hacer`. El estado de un hallazgo no dice nada nuevo. */
function text(condition: DentalCondition, status: DentalStatus, tooth: number, surfaces: ToothSurface[]): string {
  return `${conditionText(condition, tooth, surfaces)}${DENTAL_CONDITIONS[condition].kind === 'TREATMENT' ? ` · ${dentalStatusLabel(condition, status)}` : ''}`;
}
export const entryText = ({ condition, status, tooth, surface }: DentalEntry) => text(condition, status, tooth, surface ? [surface] : []);

/** `Pieza 16: Caries oclusal · nota`, para lo impreso. */
export const dentalEntryLine = (entry: DentalEntry) => [`Pieza ${entry.tooth}: ${entryText(entry)}`, entry.note].filter(Boolean).join(' · ');

/** Lo de una pieza, con las superficies de lo mismo juntas. */
export function toothTexts(entries: DentalEntry[]): string[] {
  const groups = new Map<string, DentalEntry[]>();
  for (const entry of entries) {
    const key = `${entry.condition} ${entry.status}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return [...groups.values()].map((items) => text(items[0].condition, items[0].status, items[0].tooth, items.flatMap(({ surface }) => surface ?? [])));
}

export type DentitionView = 'PERMANENT' | 'MIXED' | 'PRIMARY';
export const DENTITION_LABELS: Record<DentitionView, string> = { PERMANENT: 'Permanente', MIXED: 'Mixta', PRIMARY: 'Temporal' };

/** La dentición que toca por edad, o mixta si hay registros de la otra. */
export function defaultDentition(dateOfBirth: string, at: string, entries: DentalEntry[]): DentitionView {
  const years = (Date.parse(at) - Date.parse(dateOfBirth)) / (365.25 * 864e5);
  const view: DentitionView = years < 6 ? 'PRIMARY' : years < 13 ? 'MIXED' : 'PERMANENT';
  return view !== 'MIXED' && entries.some(({ tooth }) => isPrimary(tooth) !== (view === 'PRIMARY')) ? 'MIXED' : view;
}
