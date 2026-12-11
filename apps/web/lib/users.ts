import { ROLE_LABELS, USER_ROLES, type UserRoleName } from '@medicalos/types';

/** Persona del equipo, como la devuelve `GET /users`. */
export interface StaffMember {
  id:         string;
  firstName:  string;
  lastName:   string;
  email:      string;
  role:       UserRoleName;
  isActive:   boolean;
  /** Activo (ya entró), invitado (aún no acepta) o desactivado */
  status:     'ACTIVE' | 'INVITED' | 'INACTIVE';
  invitedAt:  string | null;
  providerId: string | null;
}

/** Qué puede hacer cada rol, en palabras; se muestra al invitar y al cambiar el rol. */
export const ROLE_HINTS: Record<UserRoleName, string> = {
  CLINIC_ADMIN: 'Todo, incluida la configuración de la clínica y el personal.',
  DOCTOR:       'Agenda, pacientes y su propio horario. Para dar consulta necesita perfil de médico.',
  RECEPTIONIST: 'Agenda (incluidos los horarios de los médicos), pacientes, cobros y caja.',
  ASSISTANT:    'Agenda y pacientes.',
  NURSE:        'Agenda, pacientes y signos vitales en las consultas.',
  ACCOUNTANT:   'Reporte de ingresos, lista de pacientes y consulta de cobros y caja, sin modificarlos.',
};

export const ROLE_OPTIONS = USER_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

export const STATUS_LABELS: Record<StaffMember['status'], string> = {
  ACTIVE:   'Activo',
  INVITED:  'Invitación pendiente',
  INACTIVE: 'Desactivado',
};
