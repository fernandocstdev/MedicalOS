/** Rol como texto (`'DOCTOR'`), compatible con el enum de Prisma y con JSON de la API. */
export type UserRoleName = 'CLINIC_ADMIN' | 'DOCTOR' | 'RECEPTIONIST' | 'ASSISTANT' | 'NURSE' | 'ACCOUNTANT';

/** Todos los roles, en el orden en que se ofrecen al invitar. */
export const USER_ROLES = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'] as const satisfies readonly UserRoleName[];

export const ROLE_LABELS: Record<UserRoleName, string> = {
  CLINIC_ADMIN: 'Administrador',
  DOCTOR:       'Médico',
  RECEPTIONIST: 'Recepción',
  ASSISTANT:    'Asistente',
  NURSE:        'Enfermería',
  ACCOUNTANT:   'Contador',
};

/**
 * Roles que pueden abrir la ficha completa de un paciente, registrarlo y editarlo.
 * El contador queda fuera: solo ve la lista (datos mínimos de identificación).
 */
export const PATIENT_RECORD_ROLES = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE'] as const satisfies readonly UserRoleName[];

/** Ven y editan la información médica de la ficha (antecedentes, alergias, medicamentos). El resto solo ve si hay alergias. */
export const MEDICAL_INFO_ROLES = ['CLINIC_ADMIN', 'DOCTOR', 'NURSE'] as const satisfies readonly UserRoleName[];

/**
 * Abren consultas y capturan signos vitales. Enfermería no lee la nota; una especialidad confidencial
 * solo la leen sus profesionales (lo decide la API en cada consulta).
 */
export const ENCOUNTER_ROLES = ['CLINIC_ADMIN', 'DOCTOR', 'NURSE'] as const satisfies readonly UserRoleName[];

/** Escriben, firman y corrigen la nota de una consulta (además, deben tener perfil de médico). */
export const ENCOUNTER_WRITE_ROLES = ['CLINIC_ADMIN', 'DOCTOR'] as const satisfies readonly UserRoleName[];

/** Ven cobros y caja. */
export const BILLING_READ_ROLES = ['CLINIC_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT'] as const satisfies readonly UserRoleName[];

/** Cobran y manejan la caja. */
export const BILLING_WRITE_ROLES = ['CLINIC_ADMIN', 'RECEPTIONIST'] as const satisfies readonly UserRoleName[];

/** Ven los presupuestos, los entregan y registran la respuesta del paciente. */
export const QUOTE_ROLES = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST'] as const satisfies readonly UserRoleName[];

/** Hacen y cancelan presupuestos (el médico, si su especialidad es dental). */
export const QUOTE_WRITE_ROLES = ['CLINIC_ADMIN', 'DOCTOR'] as const satisfies readonly UserRoleName[];

/** Ponen descuento en un presupuesto. */
export const QUOTE_DISCOUNT_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Reembolsan, cancelan cobros y cambian el descuento de uno ya hecho. */
export const BILLING_ADMIN_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Ven el reporte de ingresos y descargan los pagos. */
export const INCOME_REPORT_ROLES = ['CLINIC_ADMIN', 'ACCOUNTANT'] as const satisfies readonly UserRoleName[];

/** Ven el reporte de citas, consultas y pacientes. */
export const ACTIVITY_REPORT_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Roles que pueden dar de baja a un paciente. */
export const PATIENT_DELETE_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Roles que crean, renombran y eliminan las etiquetas de pacientes. Ponerlas a un paciente: `PATIENT_RECORD_ROLES`. */
export const TAG_ADMIN_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Roles que pueden invitar personal, cambiar su rol y desactivarlo. */
export const USER_ADMIN_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Roles que pueden modificar la configuración de la clínica (p. ej. el aviso de privacidad). */
export const CLINIC_SETTINGS_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Roles que pueden crear, editar y desactivar sucursales y consultorios. */
export const BRANCH_ADMIN_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Roles que pueden crear y editar el catálogo de servicios (precios, duración y médicos). Consultarlo, todos. */
export const SERVICE_ADMIN_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Roles que usan la agenda: ven médicos, horarios y disponibilidad. El contador queda fuera. */
export const AGENDA_ROLES = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE'] as const satisfies readonly UserRoleName[];

/** Roles que pueden registrar médicos y editar su perfil (especialidad, cédula, duración). */
export const PROVIDER_ADMIN_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/** Roles que pueden tener perfil de médico: un administrador también puede dar consulta. */
export const PROVIDER_ELIGIBLE_ROLES = ['CLINIC_ADMIN', 'DOCTOR'] as const satisfies readonly UserRoleName[];

/**
 * Roles que pueden editar el horario y los bloqueos de cualquier médico.
 * Además, cada médico puede editar los suyos (ver `canManageSchedule`).
 */
export const SCHEDULE_MANAGE_ROLES = ['CLINIC_ADMIN', 'RECEPTIONIST'] as const satisfies readonly UserRoleName[];

/** ¿Puede este usuario editar el horario y los bloqueos de ese médico? */
export function canManageSchedule(role: UserRoleName, isOwnProfile: boolean): boolean {
  return hasRole(role, SCHEDULE_MANAGE_ROLES) || (role === 'DOCTOR' && isOwnProfile);
}

export function hasRole(role: UserRoleName, allowed: readonly UserRoleName[]): boolean {
  return allowed.includes(role);
}
