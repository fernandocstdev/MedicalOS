import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';
import type { ConsentTemplate } from '@/lib/documents';
import { ConsentForm } from '../consent-form';

export default async function EditConsentPage(props: PageProps<'/configuracion/consentimientos/[id]'>) {
  const { id } = await props.params;
  const template = (await apiFetch<ConsentTemplate[]>('/consent-templates')).find((item) => item.id === id);
  if (!template) notFound();
  const { title, procedure, risks, benefits, alternatives, authorization } = template;
  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/configuracion/consentimientos"><ArrowLeftIcon /> Consentimientos</Link>
      </Button>
      <PageHeader title={title} />
      <ConsentForm id={id} initial={{ title, procedure, risks, benefits, alternatives: alternatives ?? '', authorization }} />
    </div>
  );
}
