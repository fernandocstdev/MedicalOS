import { hasRole, PROVIDER_ADMIN_ROLES } from '@medicalos/types';
import { doctorName, initials } from '@/lib/agenda';
import { getMe } from '@/lib/session';
import { getProviders } from '../providers';
import { ProvidersPanel } from '../providers-panel';

/** Médicos de la clínica. La lista vive aquí: al abrir otro médico no se vuelve a pedir. */
export default async function ProvidersLayout({ children }: LayoutProps<'/agenda/medicos'>) {
  const [me, providers] = await Promise.all([getMe(), getProviders()]);
  return (
    <ProvidersPanel canAdd={hasRole(me.user.role, PROVIDER_ADMIN_ROLES)}
      providers={providers.map((provider) => ({ id: provider.id, specialty: provider.specialty, status: provider.status, name: doctorName(provider), initials: initials(provider) }))}>
      {children}
    </ProvidersPanel>
  );
}
