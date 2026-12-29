'use client';

import { useId } from 'react';
import { DENTAL_CONDITIONS, isRightSide, isToothAbsent, isUpper, TEETH, toothName, type ToothSurface } from '@medicalos/types';
import { DENTITION_LABELS, toneOf, toothTexts, type DentalEntry, type DentitionView, type Tone } from '@/lib/dental';
import { cn } from '@/lib/utils';

interface Props {
  /** Solo lo vigente */
  entries:   DentalEntry[];
  view:      DentitionView;
  selected:  number[];
  disabled?: boolean;
  onSelect:  (tooth: number) => void;
}

/** Odontograma visto de frente: la derecha del paciente queda a la izquierda. En móvil, un cuadrante por renglón. */
export function DentalChart({ entries, view, selected, disabled, onSelect }: Props) {
  const hatch = useId();
  const rows = [
    ...(view !== 'PRIMARY' ? [TEETH.PERMANENT.upper] : []), ...(view !== 'PERMANENT' ? [TEETH.PRIMARY.upper] : []),
    ...(view !== 'PERMANENT' ? [TEETH.PRIMARY.lower] : []), ...(view !== 'PRIMARY' ? [TEETH.PERMANENT.lower] : []),
  ];
  return (
    <div className="flex flex-col gap-3">
      <svg aria-hidden="true" className="absolute size-0">
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="4" className="fill-warning-soft" /><rect width="2" height="4" className="fill-warning" />
        </pattern>
      </svg>
      <div aria-hidden="true" className="hidden justify-between text-xs text-muted-foreground sm:flex"><span>Derecha del paciente</span><span>Izquierda del paciente</span></div>
      {rows.map((teeth) => (
        <div key={teeth[0]} className="flex flex-col gap-x-3 gap-y-3 sm:flex-row">
          {[teeth.filter(isRightSide), teeth.filter((tooth) => !isRightSide(tooth))].map((half) => {
            const name = `${isUpper(half[0]) ? 'Superior' : 'Inferior'} ${isRightSide(half[0]) ? 'derecho' : 'izquierdo'}${half.length === 5 ? ' temporal' : ''}`;
            return (
              <div key={half[0]} role="group" aria-label={name} className="min-w-0 flex-1">
                <p aria-hidden="true" className="mb-1 text-xs text-muted-foreground sm:hidden">{name}</p>
                <div className="grid grid-cols-8">
                  {half.map((tooth, index) => (
                    <Tooth key={tooth} tooth={tooth} entries={entries.filter((entry) => entry.tooth === tooth)} hatch={hatch} disabled={disabled}
                      selected={selected.includes(tooth)} onSelect={() => onSelect(tooth)}
                      // Los temporales van pegados a la línea media, bajo los permanentes que los reemplazan
                      className={index === 0 && half.length === 5 && isRightSide(tooth) ? 'sm:col-start-4' : undefined} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ))}
      <Legend hatch={hatch} />
    </div>
  );
}

const TOP = '4,4 36,4 27,13 13,13', RIGHT = '36,4 36,36 27,27 27,13', BOTTOM = '36,36 4,36 13,27 27,27', LEFT = '4,36 4,4 13,13 13,27', CENTER = '13,13 27,13 27,27 13,27';

/** Dónde se dibuja cada superficie: la mesial mira a la línea media y la vestibular, hacia afuera. */
function shapes(tooth: number): [ToothSurface, string][] {
  const [mesial, distal] = isRightSide(tooth) ? [RIGHT, LEFT] : [LEFT, RIGHT];
  const [vestibular, lingual] = isUpper(tooth) ? [TOP, BOTTOM] : [BOTTOM, TOP];
  return [['MESIAL', mesial], ['DISTAL', distal], ['VESTIBULAR', vestibular], ['LINGUAL', lingual], ['OCCLUSAL', CENTER]];
}

const FILL: Record<Tone, string>   = { FINDING: 'fill-destructive', PRESENT: 'fill-primary', PLANNED: '' };
const STROKE: Record<Tone, string> = { FINDING: 'stroke-destructive', PRESENT: 'stroke-primary', PLANNED: 'stroke-warning' };
const TEXT: Record<Tone, string>   = { FINDING: 'text-destructive', PRESENT: 'text-primary', PLANNED: 'text-warning' };

function Tooth({ tooth, entries, hatch, selected, disabled, className, onSelect }: {
  tooth: number; entries: DentalEntry[]; hatch: string; selected: boolean; disabled?: boolean; className?: string; onSelect: () => void;
}) {
  const absent    = isToothAbsent(entries);
  const extract   = entries.some(({ condition, status }) => condition === 'EXTRACTION' && status === 'PLANNED');
  const crowns    = entries.filter(({ condition }) => condition === 'CROWN');
  const on        = (surface: ToothSurface, ...tones: Tone[]) => entries.filter((entry) => entry.surface === surface && tones.includes(toneOf(entry)));
  // Lo que no tiene dibujo propio va con su abreviatura
  const codes     = entries.filter(({ condition, surface }) => !surface && !['CROWN', 'ABSENT', 'EXTRACTION'].includes(condition));
  const texts     = toothTexts(entries);
  return (
    <button type="button" aria-pressed={selected} disabled={disabled} onClick={onSelect}
      aria-label={`Pieza ${tooth}, ${toothName(tooth)}. ${texts.join('; ') || 'Sin registros'}`} title={texts.join('\n') || undefined}
      className={cn('flex min-w-0 flex-col items-center rounded-lg px-0.5 pt-1 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
        selected && 'bg-primary/10 ring-2 ring-primary hover:bg-primary/10', className)}>
      <span className={cn('text-xs tabular-nums', selected ? 'font-semibold' : 'text-muted-foreground')}>{tooth}</span>
      <svg viewBox="0 0 40 40" aria-hidden="true" className="w-full max-w-11">
        <g className={cn('stroke-muted-foreground', absent && 'opacity-30')} strokeWidth="1" strokeLinejoin="round">
          {shapes(tooth).map(([surface, points]) => {
            const [base] = [...on(surface, 'FINDING'), ...on(surface, 'PRESENT')];
            return (
              <g key={surface}>
                <polygon points={points} className={base ? FILL[toneOf(base)] : 'fill-card'} />
                {on(surface, 'PLANNED').length > 0 && <polygon points={points} fill={`url(#${hatch})`} fillOpacity={base ? 0.75 : 1} />}
              </g>
            );
          })}
        </g>
        {crowns.map((crown) => (
          <circle key={crown.id} cx="20" cy="20" r={toneOf(crown) === 'PLANNED' ? 18.5 : 16} fill="none" strokeWidth="2.5" className={STROKE[toneOf(crown)]}
            strokeDasharray={toneOf(crown) === 'PLANNED' ? '4 3' : undefined} />
        ))}
        {(absent || extract) && <path d="M4 4 36 36M36 4 4 36" strokeWidth="3" strokeLinecap="round" className={absent ? 'stroke-foreground' : 'stroke-warning'} strokeDasharray={absent ? undefined : '5 4'} />}
      </svg>
      <span aria-hidden="true" className="flex h-4 max-w-full gap-0.5 overflow-hidden text-[10px] leading-4 font-semibold">
        {codes.map((entry) => <span key={entry.id} className={TEXT[toneOf(entry)]}>{DENTAL_CONDITIONS[entry.condition].code}</span>)}
      </span>
    </button>
  );
}

function Legend({ hatch }: { hatch: string }) {
  const swatch = (label: string, props: { className?: string; fill?: string }) => (
    <span className="flex items-center gap-1.5"><svg viewBox="0 0 12 12" className="size-3"><rect width="12" height="12" rx="2" {...props} /></svg>{label}</span>
  );
  return (
    <p aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {swatch('Hallazgo', { className: 'fill-destructive' })}
      {swatch('Por hacer', { fill: `url(#${hatch})` })}
      {swatch('Tratamiento', { className: 'fill-primary' })}
      <span>◯ Corona</span><span>✕ Ausente o extracción</span>
      <span>En Endodoncia · Fr Fractura · Im Implante · Mo Movilidad · Pa Lesión periapical · Pp Póntico · Pr Prótesis · Rr Resto radicular · Se Sin erupcionar</span>
    </p>
  );
}

/** Qué dentición se muestra. */
export function DentitionPicker({ view, onChange }: { view: DentitionView; onChange: (view: DentitionView) => void }) {
  return (
    <div role="group" aria-label="Dentición" className="flex w-fit gap-1 rounded-lg bg-muted p-1">
      {(Object.keys(DENTITION_LABELS) as DentitionView[]).map((item) => (
        <button key={item} type="button" aria-pressed={view === item} onClick={() => onChange(item)}
          className={cn('min-h-8 rounded-md px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50', view === item ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground')}>
          {DENTITION_LABELS[item]}
        </button>
      ))}
    </div>
  );
}

/** Lo mismo que el dibujo, en texto. */
export function DentalSummary({ entries }: { entries: DentalEntry[] }) {
  const groups: [string, Tone][] = [['Hallazgos', 'FINDING'], ['Por hacer', 'PLANNED'], ['Tratamientos', 'PRESENT']];
  return (
    <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
      {groups.map(([label, tone]) => {
        const items = entries.filter((entry) => toneOf(entry) === tone);
        if (items.length === 0) return null;
        const teeth = [...new Set(items.map(({ tooth }) => tooth))].sort((a, b) => a - b);
        return (
          <div key={tone}>
            <dt className="text-muted-foreground">{label}</dt>
            {teeth.map((tooth) => (
              <dd key={tooth} className="wrap-anywhere"><span className="font-medium tabular-nums">{tooth}</span> {toothTexts(items.filter((entry) => entry.tooth === tooth)).join('; ').replaceAll(' · Por hacer', '')}</dd>
            ))}
          </div>
        );
      })}
    </dl>
  );
}
