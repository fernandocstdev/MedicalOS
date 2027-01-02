/** Estatus de un paciente. No se captura: sale de sus visitas y citas (ver `patientStatusOf`). */
export type PatientStatusName = 'ACTIVE' | 'NEW' | 'INACTIVE';

export const PATIENT_STATUS_LABELS: Record<PatientStatusName, string> = {
  ACTIVE:   'Activo',
  NEW:      'Nuevo',
  INACTIVE: 'Inactivo',
};

/** Meses sin visitas ni citas por venir para que un paciente pase a inactivo. */
export const PATIENT_ACTIVE_MONTHS = 12;

export interface PatientActivity {
  createdAt:   Date;
  /** Última vez que se le atendió, con cita o sin ella; null = nunca */
  lastVisitAt: Date | null;
  /** Tiene una cita abierta que no ha terminado */
  hasUpcoming: boolean;
}

/**
 * - Activo: se le atendió en los últimos 12 meses, o ya se le atendió y tiene una cita por venir.
 * - Nuevo: todavía no se le atiende, y se registró en los últimos 12 meses o tiene una cita por venir.
 * - Inactivo: los demás.
 */
export function patientStatusOf({ createdAt, lastVisitAt, hasUpcoming }: PatientActivity, now = new Date()): PatientStatusName {
  const since = new Date(now);
  since.setUTCMonth(since.getUTCMonth() - PATIENT_ACTIVE_MONTHS);
  if (!hasUpcoming && (lastVisitAt ?? createdAt) < since) return 'INACTIVE';
  return lastVisitAt ? 'ACTIVE' : 'NEW';
}

/** Colores de las etiquetas de paciente, en el orden en que se ofrecen. Mismos valores que el enum de la base. */
export const PATIENT_TAG_COLORS = ['GRAY', 'BLUE', 'TEAL', 'GREEN', 'YELLOW', 'ORANGE', 'RED', 'PINK', 'PURPLE'] as const;
export type PatientTagColor = (typeof PATIENT_TAG_COLORS)[number];
