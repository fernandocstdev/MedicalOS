/** Respuesta de `GET /clinic/onboarding`. */
export interface Onboarding {
  /** El asistente ya se terminó o se dejó para después */
  completed:  boolean;
  /** La lista "Primeros pasos" del inicio se ocultó */
  listHidden: boolean;
  steps:      Record<SetupStepKey, boolean>;
  hasTeam:    boolean;
}

export type SetupStepKey = 'clinic' | 'provider' | 'schedule' | 'services' | 'privacy';

/** Pasos del asistente, en orden; `slug` va en la dirección (`/bienvenida?paso=horario`). */
export const SETUP_STEPS = [
  { key: 'clinic',   slug: 'consultorio', label: 'Consultorio', hint: 'Domicilio y zona horaria',   task: 'Completa los datos del consultorio' },
  { key: 'provider', slug: 'consulta',    label: 'Médico',      hint: 'Especialidad y cédula',      task: 'Agrega el perfil de un médico' },
  { key: 'schedule', slug: 'horario',     label: 'Horario',     hint: 'Días y horas de consulta',   task: 'Define el horario de atención' },
  { key: 'services', slug: 'servicios',   label: 'Servicios',   hint: 'Lo que ofreces y su precio', task: 'Agrega tus servicios y precios' },
  { key: 'privacy',  slug: 'privacidad',  label: 'Privacidad',  hint: 'Aviso para tus pacientes',   task: 'Publica tu aviso de privacidad' },
] as const satisfies readonly { key: SetupStepKey; slug: string; label: string; hint: string; task: string }[];

export type SetupSlug = (typeof SETUP_STEPS)[number]['slug'] | 'listo';

export const SETUP_PATH = '/bienvenida';

export const setupHref = (slug: SetupSlug) => `${SETUP_PATH}?paso=${slug}`;
