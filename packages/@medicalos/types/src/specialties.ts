/** Formas comunes de escribir una especialidad del catálogo base (claves sin acentos, en minúsculas). */
const ALIASES: Record<string, string> = {
  'medico general': 'medicina general', 'medica general': 'medicina general', 'medicina gral': 'medicina general', general: 'medicina general',
  pediatra: 'pediatria',
  ginecologo: 'ginecologia', ginecologa: 'ginecologia', 'ginecologia y obstetricia': 'ginecologia',
  odontologo: 'odontologia', odontologa: 'odontologia', dentista: 'odontologia',
  psicologo: 'psicologia', psicologa: 'psicologia',
  nutriologo: 'nutricion', nutriologa: 'nutricion', nutriologia: 'nutricion', nutricionista: 'nutricion',
  fisioterapeuta: 'fisioterapia',
  dermatologo: 'dermatologia', dermatologa: 'dermatologia',
};

/** `Médico  General` → `medicina general`: identifica una especialidad sin importar cómo se escribió. */
export function specialtyKey(name: string): string {
  const key = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  return ALIASES[key] ?? key;
}

/** Psicología, psiquiatría y afines son confidenciales por omisión (ADR 0007). */
export const isConfidentialSpecialty = (key: string) => /psi[cq]/.test(key);
