import { notFound } from 'next/navigation';
import { apiFetch } from '@/lib/api-client';
import type { ConsentTemplate } from '@/lib/documents';
import { SettingsHeader } from '../../../settings-parts';
import { ConsentForm } from '../consent-form';

export default async function EditConsentPage(props: PageProps<'/configuracion/consentimientos/[id]'>) {
  const { id } = await props.params;
  const template = (await apiFetch<ConsentTemplate[]>('/consent-templates')).find((item) => item.id === id);
  if (!template) notFound();
  const { title, procedure, risks, benefits, alternatives, authorization } = template;
  return (
    <>
      <SettingsHeader back={{ href: '/configuracion/consentimientos', label: 'Consentimientos' }} title={title} />
      <ConsentForm id={id} initial={{ title, procedure, risks, benefits, alternatives: alternatives ?? '', authorization }} />
    </>
  );
}
