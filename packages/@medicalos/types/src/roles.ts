/** Rol como texto (`'DOCTOR'`), compatible con el enum de Prisma y con JSON de la API. */
export type UserRoleName = 'CLINIC_ADMIN' | 'DOCTOR' | 'RECEPTIONIST' | 'ASSISTANT' | 'ACCOUNTANT';

export const ROLE_LABELS: Record<UserRoleName, string> = {
  CLINIC_ADMIN: 'Administrador',
  DOCTOR:       'Médico',
  RECEPTIONIST: 'Recepción',
  ASSISTANT:    'Asistente',
  ACCOUNTANT:   'Contador',
};

/**
 * Roles que pueden abrir la ficha completa de un paciente, registrarlo y editarlo.
 * El contador queda fuera: solo ve la lista (datos mínimos de identificación).
 */
export const PATIENT_RECORD_ROLES = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT'] as const satisfies readonly UserRoleName[];

/** Roles que pueden dar de baja a un paciente. */
export const PATIENT_DELETE_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Roles que pueden modificar la configuración de la clínica (p. ej. el aviso de privacidad). */
export const CLINIC_SETTINGS_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

export function hasRole(role: UserRoleName, allowed: readonly UserRoleName[]): boolean {
  return allowed.includes(role);
}
