import { CircleCheckIcon, CirclePlusIcon, CircleXIcon, type LucideIcon } from 'lucide-react';
import { PATIENT_STATUS_LABELS, type PatientStatusName } from '@medicalos/types';
import { cn } from '@/lib/utils';

const STYLES: Record<PatientStatusName, { icon: LucideIcon; chip: string }> = {
  ACTIVE:   { icon: CircleCheckIcon, chip: 'bg-success-soft text-success' },
  NEW:      { icon: CirclePlusIcon,  chip: 'bg-info-soft text-info' },
  INACTIVE: { icon: CircleXIcon,     chip: 'bg-muted text-muted-foreground' },
};

/** Estatus de un paciente: ícono + texto + color. */
export function PatientStatusChip({ status }: { status: PatientStatusName }) {
  const { icon: Icon, chip } = STYLES[status];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', chip)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
      {PATIENT_STATUS_LABELS[status]}
    </span>
  );
}
