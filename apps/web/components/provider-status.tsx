import { CircleAlertIcon, CircleCheckIcon, CircleMinusIcon, type LucideIcon } from 'lucide-react';
import { PROVIDER_STATUS_LABELS, type ProviderStatusName } from '@medicalos/types';
import { cn } from '@/lib/utils';

const STYLES: Record<ProviderStatusName, { icon: LucideIcon; chip: string }> = {
  ACTIVE:      { icon: CircleCheckIcon, chip: 'bg-success-soft text-success' },
  ABSENT:      { icon: CircleMinusIcon, chip: 'bg-muted text-muted-foreground' },
  NO_SCHEDULE: { icon: CircleAlertIcon, chip: 'bg-warning-soft text-warning' },
};

/** Estatus de un médico: ícono + texto + color. */
export function ProviderStatusChip({ status }: { status: ProviderStatusName }) {
  const { icon: Icon, chip } = STYLES[status];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', chip)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
      {PROVIDER_STATUS_LABELS[status]}
    </span>
  );
}
