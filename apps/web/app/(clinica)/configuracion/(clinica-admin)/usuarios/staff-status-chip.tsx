import { CircleCheckIcon, CircleXIcon, MailIcon, type LucideIcon } from 'lucide-react';
import { STATUS_LABELS, type StaffMember } from '@/lib/users';
import { cn } from '@/lib/utils';

const STYLES: Record<StaffMember['status'], { icon: LucideIcon; chip: string }> = {
  ACTIVE:   { icon: CircleCheckIcon, chip: 'bg-success-soft text-success' },
  INVITED:  { icon: MailIcon,        chip: 'bg-warning-soft text-warning' },
  INACTIVE: { icon: CircleXIcon,     chip: 'bg-muted text-muted-foreground' },
};

/** Estado de una persona del equipo: ícono + texto + color. */
export function StaffStatusChip({ status }: { status: StaffMember['status'] }) {
  const { icon: Icon, chip } = STYLES[status];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', chip)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
      {STATUS_LABELS[status]}
    </span>
  );
}
