import 'server-only';
import { hasRole, PATIENT_RECORD_ROLES, type PatientStatusName } from '@medicalos/types';
import { listPatientsQuerySchema } from '@medicalos/validations';
import { initials } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { ageSexText, formatPhone, PATIENT_FILTERS, type PatientPage, type PatientTagRef } from '@/lib/patients';
import { getMe } from '@/lib/session';

const PAGE_SIZE = 50;

/** Lo que muestra un renglón; al navegador no llega nada más del paciente. */
export interface PatientRow {
  id:       string;
  name:     string;
  initials: string;
  about:    string;
  photoUrl: string | null;
  tags:     PatientTagRef[];
  /** null para quien no abre fichas */
  status:   PatientStatusName | null;
  /** Solo para quien no abre fichas, que no tiene otro lugar donde verlo */
  phone:    string | null;
}
export interface PatientList {
  rows:   PatientRow[];
  total:  number;
  page:   number;
  pages:  number;
  /** Por qué no se aplicaron los filtros */
  error?: string;
}

/** Una página de la lista con el texto y los filtros de la dirección (`q=…&sex=…&page=…`). */
export async function loadPatientList(query: string): Promise<PatientList> {
  const params = new URLSearchParams(query);
  const me     = await getMe();
  const canOpenRecords = hasRole(me.user.role, PATIENT_RECORD_ROLES);

  const q       = (params.get('q') ?? '').trim().slice(0, 100);
  const entered = Object.fromEntries(PATIENT_FILTERS
    .filter((name) => canOpenRecords || name !== 'tagId')
    .map((name) => [name, params.get(name)?.trim() ?? '']).filter(([, value]) => value));
  // Un filtro inválido (fechas invertidas, enlace viejo) se avisa y no se aplica
  const check = listPatientsQuerySchema.safeParse(entered);
  const load  = (page: number) => apiFetch<PatientPage>(`/patients?${new URLSearchParams({
    ...(q ? { q } : {}), ...(check.success ? entered : {}), page: String(page), pageSize: String(PAGE_SIZE),
  })}`);

  const asked = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  let data    = await load(asked);
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const page  = Math.min(asked, pages);
  // Una página que ya no existe (se dio de baja a alguien, enlace viejo) lleva a la última
  if (page !== asked) data = await load(page);

  return {
    rows: data.items.map((patient) => ({
      id: patient.id, name: `${patient.firstName} ${patient.lastName}`, initials: initials(patient), about: ageSexText(patient),
      photoUrl: patient.photoUrl, tags: patient.tags, status: patient.status, phone: canOpenRecords ? null : formatPhone(patient.phone),
    })),
    total: data.total, page, pages,
    ...(check.success ? {} : { error: check.error.issues[0]?.message }),
  };
}
