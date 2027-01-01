import { doctorName, type Provider } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { SettingsHeader } from '../../../settings-parts';
import { createService } from '../actions';
import { ServiceForm } from '../service-form';

export default async function NewServicePage() {
  const providers = await apiFetch<Provider[]>('/providers');
  return (
    <>
      <SettingsHeader back={{ href: '/configuracion/servicios', label: 'Servicios' }} title="Agregar servicio" />
      <ServiceForm
        action={createService}
        initial={{ name: '', description: '', durationMinutes: '30', price: '', providerIds: providers.length === 1 ? [providers[0].id] : [] }}
        providers={providers.map((provider) => ({ id: provider.id, name: `${doctorName(provider)} · ${provider.specialty}` }))}
        submitLabel="Agregar servicio"
        cancelHref="/configuracion/servicios"
      />
    </>
  );
}
