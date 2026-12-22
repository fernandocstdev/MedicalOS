/** Zonas horarias de México que puede elegir una clínica (IANA), con los lugares que la identifican. */
export const CLINIC_TIME_ZONES = [
  { value: 'America/Mexico_City',   label: 'Centro (Ciudad de México y la mayor parte del país)' },
  { value: 'America/Cancun',        label: 'Sureste (Quintana Roo)' },
  { value: 'America/Mazatlan',      label: 'Pacífico (Sinaloa, Nayarit y Baja California Sur)' },
  { value: 'America/Hermosillo',    label: 'Sonora' },
  { value: 'America/Tijuana',       label: 'Noroeste (Baja California)' },
  { value: 'America/Ciudad_Juarez', label: 'Ciudad Juárez y frontera de Chihuahua' },
  { value: 'America/Ojinaga',       label: 'Ojinaga' },
  { value: 'America/Matamoros',     label: 'Frontera de Tamaulipas, Nuevo León y Coahuila' },
] as const;

export type ClinicTimeZone = (typeof CLINIC_TIME_ZONES)[number]['value'];
