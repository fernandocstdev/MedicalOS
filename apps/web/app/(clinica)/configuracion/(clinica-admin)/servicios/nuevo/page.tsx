import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { doctorName, type Provider } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { createService } from '../actions';
import { ServiceForm } from '../service-form';

export default async function NewServicePage() {
  const providers = await apiFetch<Provider[]>('/providers');
  return (
    <div className="max-w-2xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/configuracion/servicios"><ArrowLeftIcon /> Servicios</Link>
      </Button>
      <PageHeader title="Nuevo servicio" />
      <ServiceForm
        action={createService}
        initial={{ name: '', description: '', durationMinutes: '30', price: '', providerIds: providers.length === 1 ? [providers[0].id] : [] }}
        providers={providers.map((provider) => ({ id: provider.id, name: `${doctorName(provider)} · ${provider.specialty}` }))}
        submitLabel="Crear servicio"
        cancelHref="/configuracion/servicios"
      />
    </div>
  );
}
