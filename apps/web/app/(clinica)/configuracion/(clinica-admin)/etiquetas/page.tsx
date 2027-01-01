import { apiFetch } from '@/lib/api-client';
import type { PatientTag } from '@/lib/patients';
import { Tags } from './tags';

/** Catálogo de etiquetas para organizar a los pacientes. */
export default async function TagsPage() {
  return <Tags tags={await apiFetch<PatientTag[]>('/patient-tags')} />;
}
