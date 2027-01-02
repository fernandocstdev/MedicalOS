import { CircleCheckBigIcon, CircleDashedIcon, CircleXIcon, LockIcon } from 'lucide-react';
import { StatusChip } from '@/components/status-chip';
import type { EncounterStatus } from '@/lib/encounters';

export function EncounterStatusChip({ status }: { status: EncounterStatus }) {
  if (status === 'SIGNED') return <StatusChip icon={CircleCheckBigIcon} tone="success">Firmada</StatusChip>;
  return status === 'CANCELLED'
    ? <StatusChip icon={CircleXIcon} tone="neutral">Cancelada</StatusChip>
    : <StatusChip icon={CircleDashedIcon} tone="warning">Borrador</StatusChip>;
}

export function ConfidentialChip() {
  return <StatusChip icon={LockIcon} tone="neutral">Confidencial</StatusChip>;
}
