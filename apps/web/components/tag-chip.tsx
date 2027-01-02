import type { PatientTagColor } from '@medicalos/types';
import { cn } from '@/lib/utils';

/** Fondo y texto del color que eligió la clínica. */
const CHIP: Record<PatientTagColor, string> = {
  GRAY:   'bg-tag-gray-soft text-tag-gray',
  BLUE:   'bg-tag-blue-soft text-tag-blue',
  TEAL:   'bg-tag-teal-soft text-tag-teal',
  GREEN:  'bg-tag-green-soft text-tag-green',
  YELLOW: 'bg-tag-yellow-soft text-tag-yellow',
  ORANGE: 'bg-tag-orange-soft text-tag-orange',
  RED:    'bg-tag-red-soft text-tag-red',
  PINK:   'bg-tag-pink-soft text-tag-pink',
  PURPLE: 'bg-tag-purple-soft text-tag-purple',
};
const DOT: Record<PatientTagColor, string> = {
  GRAY: 'bg-tag-gray-dot', BLUE: 'bg-tag-blue-dot', TEAL: 'bg-tag-teal-dot', GREEN: 'bg-tag-green-dot', YELLOW: 'bg-tag-yellow-dot',
  ORANGE: 'bg-tag-orange-dot', RED: 'bg-tag-red-dot', PINK: 'bg-tag-pink-dot', PURPLE: 'bg-tag-purple-dot',
};

/** Etiqueta de un paciente. Rectangular y sin ícono, para no confundirla con un estado. */
export function TagChip({ name, color, className }: { name: string; color: PatientTagColor; className?: string }) {
  return <span className={cn('max-w-full truncate rounded-md px-2 py-0.5 text-xs font-medium', CHIP[color], className)}>{name}</span>;
}

/** El color solo, junto al nombre de la etiqueta. */
export function TagDot({ color, className }: { color: PatientTagColor; className?: string }) {
  return <span aria-hidden className={cn('inline-block size-2.5 shrink-0 rounded-full', DOT[color], className)} />;
}
