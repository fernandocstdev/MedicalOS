import { CircleCheckIcon, CircleXIcon, MailIcon, type LucideIcon } from 'lucide-react';
import { STATUS_LABELS, type StaffMember } from '@/lib/users';
import { StatusChip, type StatusTone } from '@/components/status-chip';

const STYLES: Record<StaffMember['status'], { icon: LucideIcon; tone: StatusTone }> = {
  ACTIVE:   { icon: CircleCheckIcon, tone: 'success' },
  INVITED:  { icon: MailIcon,        tone: 'info' },
  INACTIVE: { icon: CircleXIcon,     tone: 'neutral' },
};

/** Estado de una persona del equipo: ícono + texto. */
export function StaffStatusChip({ status }: { status: StaffMember['status'] }) {
  return <StatusChip {...STYLES[status]}>{STATUS_LABELS[status]}</StatusChip>;
}
