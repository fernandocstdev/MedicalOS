import { redirect } from 'next/navigation';
import { ENCOUNTER_WRITE_ROLES, hasRole } from '@medicalos/types';
import { initials, localDateOf, todayIn } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import type { PendingStudyOrder } from '@/lib/documents';
import { getMe } from '@/lib/session';
import { StudiesPanel } from '../studies-panel';

/** Tope de `GET /study-orders/pending` */
const PENDING_LIMIT = 100;

/** Órdenes de estudios propias que aún esperan algún resultado. La lista vive aquí: al abrir otra orden no se vuelve a pedir. */
export default async function PendingStudiesLayout({ children }: LayoutProps<'/estudios'>) {
  const { user, tenant } = await getMe();
  if (!hasRole(user.role, ENCOUNTER_WRITE_ROLES)) redirect('/');
  const orders = await apiFetch<PendingStudyOrder[]>('/study-orders/pending');
  const today  = todayIn(tenant.timezone);
  const waiting = (issuedAt: string) => {
    const days = Math.round((Date.parse(today) - Date.parse(localDateOf(issuedAt, tenant.timezone))) / 86_400_000);
    return days < 1 ? 'Hoy' : days === 1 ? '1 día' : `${days.toLocaleString('es-MX')} días`;
  };
  return (
    <StudiesPanel limit={PENDING_LIMIT} orders={orders.map(({ id, issuedAt, patient, missing }) => ({
      id, issuedAt, waiting: waiting(issuedAt), missing: missing.join(', '), name: `${patient.firstName} ${patient.lastName}`, initials: initials(patient),
    }))}>
      {children}
    </StudiesPanel>
  );
}
