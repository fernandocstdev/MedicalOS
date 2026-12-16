import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { apiFetch } from '@/lib/api-client';
import type { PatientTag } from '@/lib/patients';
import { Tags } from './tags';

/** Catálogo de etiquetas para organizar a los pacientes. */
export default async function TagsPage() {
  const tags = await apiFetch<PatientTag[]>('/patient-tags');
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Etiquetas"
        description="Para organizar y filtrar pacientes. Las ve todo el personal que abre fichas, así que no las uses para diagnósticos ni otra información médica."
      />
      <Card><CardContent><Tags tags={tags} /></CardContent></Card>
    </div>
  );
}
