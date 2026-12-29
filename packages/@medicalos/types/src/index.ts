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

/** Días de prueba gratis de una clínica que se registra sola. */
export const TRIAL_DAYS = 14;

/** Plan que se prueba: con Starter, un consultorio con dos médicos no podría probar el sistema completo. */
export const TRIAL_PLAN = 'CLINICA' satisfies `${PlanType}`;

/** Cuántas clínicas puede registrar una misma cuenta por autoservicio (evita abusos). */
export const MAX_CLINICS_PER_ACCOUNT = 3;

/**
 * Límites por plan — fuente de verdad compartida. Cuentan los médicos con acceso y las sucursales activas;
 * pacientes, consultorios y demás usuarios no tienen límite.
 */
export const PLAN_LIMITS: Record<PlanType, { maxDoctors: number; maxBranches: number }> = {
  [PlanType.STARTER]: { maxDoctors: 1,  maxBranches: 1        },
  [PlanType.CLINICA]: { maxDoctors: 5,  maxBranches: 2        },
  [PlanType.PRO]:     { maxDoctors: 10, maxBranches: Infinity },
};

export type BillingInterval = 'month' | 'year';

/** Precio en pesos mexicanos con IVA incluido. El anual cobra 10 meses. Al cambiarlos, correr `pnpm stripe:setup`. */
export const PLAN_PRICES: Record<PlanType, Record<BillingInterval, number>> = {
  [PlanType.STARTER]: { month: 449,   year: 4_490  },
  [PlanType.CLINICA]: { month: 1_099, year: 10_990 },
  [PlanType.PRO]:     { month: 2_099, year: 20_990 },
};
// Roles y permisos (compartidos por web y API)
export * from './client-ip';
export * from './roles';
// Resolución del tenant (compartida por web y API)
export * from './tenant-slug';
// Ciclo de la cita (compartido por web y API)
export * from './appointments';
export * from './arco';
export * from './audit';
export * from './specialties';
export * from './time-zones';
export * from './subscription';
export * from './dental';
export * from './documents';
export * from './billing';
export * from './files';
export * from './quotes';
export * from './patients';
export * from './providers';
