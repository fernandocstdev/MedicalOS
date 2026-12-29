import { CircleCheckIcon, CirclePlusIcon, CircleXIcon, type LucideIcon } from 'lucide-react';
import { PATIENT_STATUS_LABELS, type PatientStatusName } from '@medicalos/types';
import { StatusChip, type StatusTone } from '@/components/status-chip';

const STYLES: Record<PatientStatusName, { icon: LucideIcon; tone: StatusTone }> = {
  ACTIVE:   { icon: CircleCheckIcon, tone: 'quiet' },
  NEW:      { icon: CirclePlusIcon,  tone: 'strong' },
  INACTIVE: { icon: CircleXIcon,     tone: 'quiet' },
};

/** Estatus de un paciente: ícono + texto. */
export function PatientStatusChip({ status }: { status: PatientStatusName }) {
  return <StatusChip {...STYLES[status]}>{PATIENT_STATUS_LABELS[status]}</StatusChip>;
}
