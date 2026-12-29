import { CircleCheckBigIcon, CircleDashedIcon, LockIcon } from 'lucide-react';
import { StatusChip } from '@/components/status-chip';
import type { EncounterStatus } from '@/lib/encounters';

export function EncounterStatusChip({ status }: { status: EncounterStatus }) {
  return status === 'SIGNED'
    ? <StatusChip icon={CircleCheckBigIcon} tone="success">Firmada</StatusChip>
    : <StatusChip icon={CircleDashedIcon} tone="warning">Borrador</StatusChip>;
}

export function ConfidentialChip() {
  return <StatusChip icon={LockIcon} tone="neutral">Confidencial</StatusChip>;
}
