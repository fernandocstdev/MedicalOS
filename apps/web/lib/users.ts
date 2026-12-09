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
  RECEPTIONIST: 'Agenda (incluidos los horarios de los médicos) y pacientes.',
  ASSISTANT:    'Agenda y pacientes.',
  NURSE:        'Agenda y pacientes. Signos vitales cuando llegue el módulo de consultas.',
  ACCOUNTANT:   'Solo la lista de pacientes por ahora; pagos y reportes más adelante.',
};

export const ROLE_OPTIONS = USER_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

export const STATUS_LABELS: Record<StaffMember['status'], string> = {
  ACTIVE:   'Activo',
  INVITED:  'Invitación pendiente',
  INACTIVE: 'Desactivado',
};
