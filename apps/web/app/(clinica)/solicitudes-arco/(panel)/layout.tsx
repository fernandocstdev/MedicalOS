import { Suspense } from 'react';
import { apiFetch } from '@/lib/api-client';
import { personName, type ArcoRequest } from '@/lib/arco';
import { requireArcoAdmin } from '@/lib/arco-server';
import { ArcoPanel } from '../arco-panel';

/** Solicitudes de derechos ARCO, con su plazo legal. La lista vive aquí: al abrir otra solicitud no se vuelve a pedir. */
export default async function ArcoRequestsLayout({ children }: LayoutProps<'/solicitudes-arco'>) {
  const { today } = await requireArcoAdmin();
  // Las pendientes primero, la que vence antes arriba
  const requests = await apiFetch<ArcoRequest[]>('/arco-requests');
  return (
    <Suspense>
      <ArcoPanel today={today} requests={requests.map(({ id, type, status, dueOn, resolvedAt, patient }) => ({ id, type, status, dueOn, resolvedAt, name: personName(patient) }))}>
        {children}
      </ArcoPanel>
    </Suspense>
  );
}
