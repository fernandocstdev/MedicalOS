import { CircleAlertIcon, CircleCheckIcon, CircleMinusIcon, type LucideIcon } from 'lucide-react';
import { PROVIDER_STATUS_LABELS, type ProviderStatusName } from '@medicalos/types';
import { StatusChip, type StatusTone } from '@/components/status-chip';

const STYLES: Record<ProviderStatusName, { icon: LucideIcon; tone: StatusTone }> = {
  ACTIVE:      { icon: CircleCheckIcon, tone: 'quiet' },
  ABSENT:      { icon: CircleMinusIcon, tone: 'quiet' },
  NO_SCHEDULE: { icon: CircleAlertIcon, tone: 'strong' },
};

/** Estatus de un médico: ícono + texto. */
export function ProviderStatusChip({ status }: { status: ProviderStatusName }) {
  return <StatusChip {...STYLES[status]}>{PROVIDER_STATUS_LABELS[status]}</StatusChip>;
}
