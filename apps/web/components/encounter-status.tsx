import { CircleCheckBigIcon, CircleDashedIcon, LockIcon } from 'lucide-react';
import type { EncounterStatus } from '@/lib/encounters';
import { cn } from '@/lib/utils';

const CHIP = 'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap';

export function EncounterStatusChip({ status }: { status: EncounterStatus }) {
  const signed = status === 'SIGNED';
  const Icon = signed ? CircleCheckBigIcon : CircleDashedIcon;
  return (
    <span className={cn(CHIP, signed ? 'bg-success-soft text-success' : 'bg-muted text-muted-foreground')}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
      {signed ? 'Firmada' : 'Borrador'}
    </span>
  );
}

export function ConfidentialChip() {
  return (
    <span className={cn(CHIP, 'bg-muted text-muted-foreground')}>
      <LockIcon aria-hidden className="size-3.5" strokeWidth={1.75} /> Confidencial
    </span>
  );
}
