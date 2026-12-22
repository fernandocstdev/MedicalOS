// Enums del dominio
export enum UserRole {
  CLINIC_ADMIN  = 'CLINIC_ADMIN',
  DOCTOR        = 'DOCTOR',
  RECEPTIONIST  = 'RECEPTIONIST',
  ASSISTANT     = 'ASSISTANT',
  ACCOUNTANT    = 'ACCOUNTANT',
}

export enum AppointmentStatus {
  PENDING     = 'PENDING',
  CONFIRMED   = 'CONFIRMED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED   = 'COMPLETED',
  CANCELLED   = 'CANCELLED',
  NO_SHOW     = 'NO_SHOW',
}

export enum PaymentMethod {
  CASH     = 'CASH',
  TRANSFER = 'TRANSFER',
  CARD     = 'CARD',
}

export enum TenantStatus {
  TRIALING  = 'TRIALING',
  ACTIVE    = 'ACTIVE',
  PAST_DUE  = 'PAST_DUE',
  SUSPENDED = 'SUSPENDED',
  CANCELLED = 'CANCELLED',
}

export enum PlanType {
  STARTER = 'STARTER',
  CLINICA = 'CLINICA',
  PRO     = 'PRO',
}

// Interfaces del dominio
export interface Patient {
  id:              string;
  firstName:       string;
  lastName:        string;
  dateOfBirth:     Date;
  sex:             'MALE' | 'FEMALE' | 'OTHER';
  curp?:           string;
  phone:           string;
  email?:          string;
  consentGivenAt?: Date;
}

export interface Appointment {
  id:         string;
  providerId: string;
  patientId:  string;
  startsAt:   Date;
  endsAt:     Date;
  status:     AppointmentStatus;
  reason?:    string;
}

export interface Provider {
  id:              string;
  userId:          string;
  specialty:       string;
  licenseNumber:   string;
  defaultDuration: number;
}

// Límites por plan — fuente de verdad compartida
// Las sucursales cuentan solo las activas; los consultorios no tienen límite.
/** Días de prueba gratis de una clínica que se registra sola (plan Starter). */
export const TRIAL_DAYS = 14;

/** Cuántas clínicas puede registrar una misma cuenta por autoservicio (evita abusos). */
export const MAX_CLINICS_PER_ACCOUNT = 3;

export const PLAN_LIMITS: Record<PlanType, { maxDoctors: number; maxPatients: number; maxBranches: number }> = {
  [PlanType.STARTER]: { maxDoctors: 1,  maxPatients: 200,      maxBranches: 1        },
  [PlanType.CLINICA]: { maxDoctors: 3,  maxPatients: 800,      maxBranches: 2        },
  [PlanType.PRO]:     { maxDoctors: 10, maxPatients: Infinity, maxBranches: Infinity },
};
// Roles y permisos (compartidos por web y API)
export * from './client-ip';
export * from './roles';
// Resolución del tenant (compartida por web y API)
export * from './tenant-slug';
// Ciclo de la cita (compartido por web y API)
export * from './appointments';
export * from './arco';
export * from './specialties';
export * from './time-zones';
export * from './subscription';
export * from './documents';
export * from './billing';
export * from './files';
