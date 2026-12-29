import { specialtyKey } from './specialties';

/** Odontograma (ADR 0007): piezas, superficies, catálogo de condiciones y sus reglas. Compartido por web y API. */

const arch = (quadrants: [number, number], last: number) => [
  ...Array.from({ length: last }, (_, i) => quadrants[0] * 10 + last - i),
  ...Array.from({ length: last }, (_, i) => quadrants[1] * 10 + i + 1),
];

/** Piezas en notación FDI, en el orden en que se ven de frente: primero la derecha del paciente. */
export const TEETH = {
  PERMANENT: { upper: arch([1, 2], 8), lower: arch([4, 3], 8) },
  PRIMARY:   { upper: arch([5, 6], 5), lower: arch([8, 7], 5) },
} as const;
export type Dentition = keyof typeof TEETH;

export const ALL_TEETH: readonly number[] = Object.values(TEETH).flatMap(({ upper, lower }) => [...upper, ...lower]);

export const quadrantOf  = (tooth: number) => Math.floor(tooth / 10);
export const isPrimary   = (tooth: number) => quadrantOf(tooth) >= 5;
export const isUpper     = (tooth: number) => [1, 2, 5, 6].includes(quadrantOf(tooth));
/** Derecha del paciente: a la izquierda de quien lo mira. */
export const isRightSide = (tooth: number) => [1, 4, 5, 8].includes(quadrantOf(tooth));
const isAnterior         = (tooth: number) => tooth % 10 <= 3;

const PERMANENT_NAMES = ['incisivo central', 'incisivo lateral', 'canino', 'primer premolar', 'segundo premolar', 'primer molar', 'segundo molar', 'tercer molar'];
const PRIMARY_NAMES   = ['incisivo central', 'incisivo lateral', 'canino', 'primer molar', 'segundo molar'];

/** `16` → `primer molar superior derecho` */
export function toothName(tooth: number): string {
  const name = (isPrimary(tooth) ? PRIMARY_NAMES : PERMANENT_NAMES)[(tooth % 10) - 1];
  return `${name} ${isUpper(tooth) ? 'superior' : 'inferior'} ${isRightSide(tooth) ? 'derecho' : 'izquierdo'}${isPrimary(tooth) ? ' temporal' : ''}`;
}

/** `OCCLUSAL` es la incisal en los anteriores; `LINGUAL`, la palatina en los superiores. */
export const TOOTH_SURFACES = ['MESIAL', 'DISTAL', 'OCCLUSAL', 'VESTIBULAR', 'LINGUAL'] as const;
export type ToothSurface = (typeof TOOTH_SURFACES)[number];

export function surfaceLabel(surface: ToothSurface, tooth: number): string {
  if (surface === 'OCCLUSAL') return isAnterior(tooth) ? 'Incisal' : 'Oclusal';
  if (surface === 'LINGUAL') return isUpper(tooth) ? 'Palatina' : 'Lingual';
  return { MESIAL: 'Mesial', DISTAL: 'Distal', VESTIBULAR: 'Vestibular' }[surface];
}

/**
 * - EXISTING: el paciente ya lo tiene
 * - PLANNED: por hacer
 * - DONE: se hizo en la consulta
 */
export const DENTAL_STATUSES = ['EXISTING', 'PLANNED', 'DONE'] as const;
export type DentalStatus = (typeof DENTAL_STATUSES)[number];

interface ConditionInfo {
  label:    string;
  /** Abreviatura en el dibujo, si no tiene uno propio */
  code:     string;
  /** Hallazgo o tratamiento */
  kind:     'FINDING' | 'TREATMENT';
  /** Se registra por superficie o en la pieza completa */
  scope:    'SURFACE' | 'TOOTH';
  statuses: readonly DentalStatus[];
}
const finding   = (label: string, code: string, scope: ConditionInfo['scope'] = 'TOOTH') => ({ label, code, kind: 'FINDING', scope, statuses: ['EXISTING'] }) as const satisfies ConditionInfo;
const treatment = (label: string, code: string, scope: ConditionInfo['scope'] = 'TOOTH') => ({ label, code, kind: 'TREATMENT', scope, statuses: DENTAL_STATUSES }) as const satisfies ConditionInfo;

/** Los mismos valores que el enum `DentalCondition` de la base. */
export const DENTAL_CONDITIONS = {
  CARIES:       finding('Caries', 'Ca', 'SURFACE'),
  FRACTURE:     finding('Fractura', 'Fr'),
  PERIAPICAL:   finding('Lesión periapical', 'Pa'),
  MOBILITY:     finding('Movilidad', 'Mo'),
  ROOT_REMNANT: finding('Resto radicular', 'Rr'),
  UNERUPTED:    finding('Sin erupcionar', 'Se'),
  ABSENT:       finding('Ausente', 'Au'),
  RESTORATION:  treatment('Obturación', 'Ob', 'SURFACE'),
  SEALANT:      treatment('Sellador', 'Sl', 'SURFACE'),
  CROWN:        treatment('Corona', 'Co'),
  ENDODONTICS:  treatment('Endodoncia', 'En'),
  // Una extracción previa es una pieza ausente
  EXTRACTION:   { ...treatment('Extracción', 'Ex'), statuses: ['PLANNED', 'DONE'] },
  IMPLANT:      treatment('Implante', 'Im'),
  PONTIC:       treatment('Póntico de puente', 'Pp'),
  DENTURE:      treatment('Prótesis removible', 'Pr'),
} as const satisfies Record<string, ConditionInfo>;
export type DentalCondition = keyof typeof DENTAL_CONDITIONS;
export const DENTAL_CONDITION_NAMES = Object.keys(DENTAL_CONDITIONS) as DentalCondition[];

export const dentalStatusLabel = (condition: DentalCondition, status: DentalStatus): string => {
  if (status === 'PLANNED') return 'Por hacer';
  if (status === 'DONE') return 'Realizado';
  return DENTAL_CONDITIONS[condition].kind === 'FINDING' ? 'Presente' : 'Ya lo tenía';
};

/** `Obturación mesial, oclusal`; `Corona` */
export function conditionText(condition: DentalCondition, tooth: number, surfaces: ToothSurface[]): string {
  const places = TOOTH_SURFACES.filter((surface) => surfaces.includes(surface)).map((surface) => surfaceLabel(surface, tooth).toLowerCase()).join(', ');
  return `${DENTAL_CONDITIONS[condition].label}${places && ` ${places}`}`;
}

type PlannedMark = { tooth: number; condition: DentalCondition; surface: ToothSurface | null };

/** Tratamientos por hacer que van en un mismo concepto del presupuesto: los de una pieza, o la prótesis completa. */
export function groupPlanned<T extends PlannedMark>(entries: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const entry of [...entries].sort((a, b) => a.tooth - b.tooth)) {
    const key = entry.condition === 'DENTURE' ? entry.condition : `${entry.tooth} ${entry.condition}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return [...groups.values()];
}

/** `Obturación mesial, oclusal, pieza 36`; `Prótesis removible, piezas 14, 15`. Todos del mismo tratamiento. */
export function plannedText(entries: PlannedMark[]): string {
  const teeth = [...new Set(entries.map(({ tooth }) => tooth))].sort((a, b) => a - b);
  const [{ condition }] = entries;
  const text = teeth.length === 1 ? conditionText(condition, teeth[0], entries.flatMap(({ surface }) => surface ?? [])) : DENTAL_CONDITIONS[condition].label;
  return `${text}, ${teeth.length === 1 ? 'pieza' : 'piezas'} ${teeth.join(', ')}`;
}

export interface ToothMark { condition: DentalCondition; surface: ToothSurface | null; status: DentalStatus }

const inPlace = ({ status }: ToothMark) => status !== 'PLANNED';
const isGone  = (mark: ToothMark) => mark.condition === 'ABSENT' || (mark.condition === 'EXTRACTION' && mark.status === 'DONE');
const REPLACEMENTS: DentalCondition[] = ['IMPLANT', 'PONTIC', 'DENTURE'];
const ON_CROWN: DentalCondition[]     = ['CARIES', 'FRACTURE', 'RESTORATION', 'SEALANT', 'CROWN'];

/** La pieza natural ya no está, con lo vigente. */
export const isToothAbsent = (marks: ToothMark[]) => marks.some(isGone);

/** Si algo se puede registrar en una pieza, con lo que tiene vigente. Sin diente no hay caries; con implante, tampoco. */
export function canRecord({ condition, status }: Pick<ToothMark, 'condition' | 'status'>, current: ToothMark[]): boolean {
  if (current.some((mark) => mark.condition === 'IMPLANT' && inPlace(mark))) return ['CROWN', 'MOBILITY', 'EXTRACTION', 'ABSENT', 'DENTURE'].includes(condition);
  if (isToothAbsent(current)) return REPLACEMENTS.includes(condition) || (condition === 'CROWN' && status === 'PLANNED');
  return true;
}

/** Lo vigente que deja de aplicar al registrar algo nuevo en la misma pieza: la obturación resuelve la caries de su superficie. */
export function supersedes(next: ToothMark, current: ToothMark): boolean {
  if (!inPlace(next)) return false;
  if (current.condition === 'UNERUPTED' && next.condition !== 'UNERUPTED') return true;
  // Lo planeado se cumplió
  if (current.condition === next.condition && current.surface === next.surface) return true;
  if (isGone(next)) return inPlace(current) || ![...REPLACEMENTS, 'CROWN'].includes(current.condition);
  switch (next.condition) {
    case 'UNERUPTED':   return inPlace(current);
    case 'IMPLANT':     return !(current.condition === 'CROWN' && !inPlace(current));
    case 'PONTIC':
    case 'DENTURE':     return REPLACEMENTS.includes(current.condition);
    case 'CROWN':       return ON_CROWN.includes(current.condition);
    case 'RESTORATION': return current.surface === next.surface && ['CARIES', 'SEALANT'].includes(current.condition);
    default:            return false;
  }
}

/** Odontología y sus ramas: su consulta lleva odontograma. */
export const isDentalSpecialty = (name: string) =>
  /odonto|dental|dentista|ortodon|endodon|periodon|prostodon|maxilofacial|rehabilitacion oral/.test(specialtyKey(name));
