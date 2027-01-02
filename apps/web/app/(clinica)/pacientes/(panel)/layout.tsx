import { Suspense } from 'react';
import { hasRole, PATIENT_RECORD_ROLES } from '@medicalos/types';
import { apiFetch } from '@/lib/api-client';
import type { PatientTag } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { loadPatientList } from '../load-list';
import { PatientsPanel } from '../patients-panel';

/** La lista vive aquí y no en cada página: al abrir otra ficha no se vuelve a pedir ni pierde su lugar. */
export default async function PatientsLayout({ children }: LayoutProps<'/pacientes'>) {
  const me = await getMe();
  // El contador ve la lista, pero no abre fichas, no ve etiquetas ni registra pacientes
  const canOpenRecords = hasRole(me.user.role, PATIENT_RECORD_ROLES);
  const [initial, tags] = await Promise.all([
    loadPatientList(''),
    canOpenRecords ? apiFetch<PatientTag[]>('/patient-tags') : Promise.resolve([]),
  ]);
  return (
    <Suspense>
      <PatientsPanel initial={initial} tags={tags.map(({ id, name, color }) => ({ id, name, color }))} canOpenRecords={canOpenRecords}>{children}</PatientsPanel>
    </Suspense>
  );
}
