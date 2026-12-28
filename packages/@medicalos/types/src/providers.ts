/** Estatus de un médico en la lista. No se captura: sale de su horario y sus bloqueos. */
export type ProviderStatusName = 'ACTIVE' | 'ABSENT' | 'NO_SCHEDULE';

export const PROVIDER_STATUS_LABELS: Record<ProviderStatusName, string> = {
  ACTIVE:      'Activo',
  ABSENT:      'Ausente',
  NO_SCHEDULE: 'Sin horario',
};

/** Sin horario no se le pueden agendar citas: se avisa antes que un bloqueo en curso. */
export function providerStatusOf({ hasSchedule, isBlocked }: { hasSchedule: boolean; isBlocked: boolean }): ProviderStatusName {
  if (!hasSchedule) return 'NO_SCHEDULE';
  return isBlocked ? 'ABSENT' : 'ACTIVE';
}
