import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { DEFAULT_CONSENT_AUTHORIZATION } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { ConsentForm } from '../consent-form';

export default function NewConsentPage() {
  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/configuracion/consentimientos"><ArrowLeftIcon /> Consentimientos</Link>
      </Button>
      <PageHeader title="Nuevo consentimiento" />
      <ConsentForm id={null} initial={{ title: '', procedure: '', risks: '', benefits: '', alternatives: '', authorization: DEFAULT_CONSENT_AUTHORIZATION }} />
    </div>
  );
}
