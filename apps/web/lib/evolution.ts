import type { VitalName } from '@medicalos/validations';
import { scaleTicks, ticksBetween } from './chart';
import { bodyMassIndex } from './encounters';

/** `GET /patients/:id/evolution`; todo va de lo más antiguo a lo más reciente. */
export interface Evolution {
  vitals: (Record<VitalName, number | null> & { at: string; encounterId: string })[];
  forms:  {
    specialty: { id: string; name: string; confidential: boolean };
    measures:  { key: string; label: string; unit: string | null; scale: { min: number; max: number } | null; points: { at: string; encounterId: string; value: number }[] }[];
  }[];
}

/** Una medición en una fecha; la presión lleva dos cifras. */
export interface MeasurePoint { at: string; encounterId: string; values: number[] }

export interface Measure {
  id:     string;
  label:  string;
  unit:   string | null;
  scale:  { min: number; max: number } | null;
  /** Nombre de cada línea si lleva más de una */
  lines:  string[];
  points: MeasurePoint[];
}

export interface MeasureGroup { id: string; title: string; confidential: boolean; measures: Measure[] }

type VitalsRow = Evolution['vitals'][number];
const one = (value: number | null) => (value === null ? null : [value]);

const VITAL_MEASURES: { id: string; label: string; unit: string | null; lines?: string[]; read: (row: VitalsRow) => number[] | null }[] = [
  { id: 'weight',      label: 'Peso',               unit: 'kg',    read: (row) => one(row.weightKg) },
  { id: 'bmi',         label: 'IMC',                unit: null,    read: (row) => one(bodyMassIndex(row)) },
  { id: 'pressure',    label: 'Presión',            unit: 'mmHg',  lines: ['Sistólica', 'Diastólica'],
    read: ({ systolic, diastolic }) => (systolic === null || diastolic === null ? null : [systolic, diastolic]) },
  { id: 'glucose',     label: 'Glucosa',            unit: 'mg/dL', read: (row) => one(row.glucose) },
  { id: 'heart',       label: 'Frec. cardiaca',     unit: 'lpm',   read: (row) => one(row.heartRate) },
  { id: 'respiratory', label: 'Frec. respiratoria', unit: 'rpm',   read: (row) => one(row.respiratoryRate) },
  { id: 'temperature', label: 'Temperatura',        unit: '°C',    read: (row) => one(row.temperatureC) },
  { id: 'spo2',        label: 'Saturación',         unit: '%',     read: (row) => one(row.spo2) },
  { id: 'height',      label: 'Talla',              unit: 'cm',    read: (row) => one(row.heightCm) },
];

/** Lo que se midió al menos dos veces, por grupo: con una sola medición no hay evolución. */
export function measureGroups({ vitals, forms }: Evolution): MeasureGroup[] {
  const groups: MeasureGroup[] = [
    {
      id: 'vitals', title: 'Signos vitales', confidential: false,
      measures: VITAL_MEASURES.map(({ read, lines = [], ...measure }) => ({
        ...measure, lines, scale: null,
        points: vitals.flatMap((row) => {
          const values = read(row);
          return values ? [{ at: row.at, encounterId: row.encounterId, values }] : [];
        }),
      })),
    },
    ...forms.map(({ specialty, measures }) => ({
      id: specialty.id, title: specialty.name, confidential: specialty.confidential,
      measures: measures.map(({ key, points, ...measure }) => ({
        ...measure, id: `${specialty.id}.${key}`, lines: [],
        points: points.map(({ value, ...point }) => ({ ...point, values: [value] })),
      })),
    })),
  ];
  return groups
    .map((group) => ({ ...group, measures: group.measures.filter(({ points }) => points.length > 1) }))
    .filter(({ measures }) => measures.length > 0);
}

const number = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 });
const signed = (value: number) => (value === 0 ? '0' : `${value > 0 ? '+' : '−'}${number.format(Math.abs(value))}`);
export const formatNumber = (value: number) => number.format(value);

/** `120/80 mmHg`, `7 de 10` */
export function measureText({ unit, scale }: Pick<Measure, 'unit' | 'scale'>, { values }: MeasurePoint): string {
  const text = values.map(formatNumber).join('/');
  return scale ? `${text} de ${scale.max}` : unit ? `${text} ${unit}` : text;
}

/** Cuánto cambió entre dos mediciones: `−1.2 kg`, `+5/−2 mmHg`, `sin cambio`. */
export function changeText({ unit }: Pick<Measure, 'unit'>, from: MeasurePoint, to: MeasurePoint): string {
  const changes = to.values.map((value, index) => Number((value - from.values[index]).toFixed(3)));
  if (changes.every((change) => change === 0)) return 'sin cambio';
  return `${changes.map(signed).join('/')}${unit ? ` ${unit}` : ''}`;
}

/** Lo mínimo que abarca el eje, según el valor: así 200 g de diferencia no parecen un desplome. */
const MIN_SPAN = 0.05;

/** Cortes del eje: la escala completa, o alrededor de lo medido. */
export function measureTicks({ scale, unit, points }: Measure): number[] {
  const values = points.flatMap((point) => point.values);
  if (scale) return scaleTicks(scale.min, scale.max);
  const min = Math.min(...values), max = Math.max(...values);
  // Si todo es 0, el eje va de 0 a 1
  const least = Math.max(Math.abs(min), Math.abs(max)) * MIN_SPAN || 2;
  const pad = Math.max(0, least - (max - min)) / 2;
  const low = min >= 0 ? Math.max(0, min - pad) : min - pad;
  return ticksBetween(low, unit === '%' && max <= 100 ? Math.min(100, max + pad) : max + pad);
}
