import { CircleCheckIcon, CircleXIcon, MailIcon, type LucideIcon } from 'lucide-react';
import { STATUS_LABELS, type StaffMember } from '@/lib/users';
import { StatusChip, type StatusTone } from '@/components/status-chip';

const STYLES: Record<StaffMember['status'], { icon: LucideIcon; tone: StatusTone }> = {
  ACTIVE:   { icon: CircleCheckIcon, tone: 'quiet' },
  INVITED:  { icon: MailIcon,        tone: 'strong' },
  INACTIVE: { icon: CircleXIcon,     tone: 'quiet' },
};

/** Estado de una persona del equipo: ícono + texto. */
export function StaffStatusChip({ status }: { status: StaffMember['status'] }) {
  return <StatusChip {...STYLES[status]}>{STATUS_LABELS[status]}</StatusChip>;
}
