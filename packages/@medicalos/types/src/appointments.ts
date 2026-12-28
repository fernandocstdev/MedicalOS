/** Estado de una cita como texto, compatible con el enum de Prisma y con JSON de la API. */
export type AppointmentStatusName =
  | 'PENDING' | 'CONFIRMED' | 'WAITING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatusName, string> = {
  PENDING:     'Programada',
  CONFIRMED:   'Confirmada',
  WAITING:     'En espera',
  IN_PROGRESS: 'En consulta',
  COMPLETED:   'Completada',
  CANCELLED:   'Cancelada',
  NO_SHOW:     'No asistió',
};

/**
 * Ciclo de la cita: a qué estados puede pasar desde cada uno.
 * Programada → confirmada → en espera (llegó) → en consulta → completada. Se puede pasar a consulta
 * sin registrar la llegada; se puede cancelar mientras no haya empezado y marcar "no asistió" si no
 * llegó. Completada, cancelada y no asistió son finales.
 */
export const APPOINTMENT_TRANSITIONS: Record<AppointmentStatusName, readonly AppointmentStatusName[]> = {
  PENDING:     ['CONFIRMED', 'WAITING', 'IN_PROGRESS', 'CANCELLED', 'NO_SHOW'],
  CONFIRMED:   ['WAITING', 'IN_PROGRESS', 'CANCELLED', 'NO_SHOW'],
  WAITING:     ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED:   [],
  CANCELLED:   [],
  NO_SHOW:     [],
};

/** Estados que ya no ocupan el espacio en la agenda. */
export const FREEING_APPOINTMENT_STATUSES = ['CANCELLED'] as const satisfies readonly AppointmentStatusName[];

/** Mientras el paciente no llega se puede cambiar horario, médico, servicio y motivo. */
export const EDITABLE_APPOINTMENT_STATUSES: readonly AppointmentStatusName[] = ['PENDING', 'CONFIRMED'];

/** Con cuántas horas de anticipación se puede enviar el recordatorio de una cita. */
export const REMINDER_HOURS_OPTIONS = [24, 48] as const;

export function canTransition(from: AppointmentStatusName, to: AppointmentStatusName): boolean {
  return APPOINTMENT_TRANSITIONS[from].includes(to);
}
