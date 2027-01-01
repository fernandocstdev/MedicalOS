import { notFound } from 'next/navigation';
import { doctorName, type Provider } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { formatDuration, formatPrice, type Service } from '@/lib/services';
import { InactiveChip, SettingsHeader } from '../../../settings-parts';
import { updateService } from '../actions';
import { ServiceForm } from '../service-form';
import { ServiceStatus } from './service-status';

export default async function ServicePage(props: PageProps<'/configuracion/servicios/[id]'>) {
  const { id } = await props.params;
  const [services, providers] = await Promise.all([apiFetch<Service[]>('/services'), apiFetch<Provider[]>('/providers')]);
  const service = services.find((item) => item.id === id);
  if (!service) notFound();

  return (
    <>
      <SettingsHeader
        back={{ href: '/configuracion/servicios', label: 'Servicios' }}
        title={service.name}
        description={`${formatDuration(service.durationMinutes)} · ${formatPrice(service.price)}`}
        actions={!service.isActive && <InactiveChip>Inactivo</InactiveChip>}
      />
      <ServiceForm
        action={updateService.bind(null, service.id, service)}
        initial={{
          name: service.name, description: service.description ?? '',
          durationMinutes: String(service.durationMinutes), price: service.price, providerIds: service.providerIds,
        }}
        providers={providers.map((provider) => ({ id: provider.id, name: `${doctorName(provider)} · ${provider.specialty}` }))}
        submitLabel="Guardar cambios"
      />
      <ServiceStatus id={service.id} isActive={service.isActive} />
    </>
  );
}
