import { ClockAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { AGENDA_ROLES, ARCO_ROLES, hasRole, PATIENT_RECORD_ROLES, ROLE_LABELS } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { todayIn } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { deadlineOf, type ArcoRequest } from '@/lib/arco';
import { getMe } from '@/lib/session';

/** Solicitudes ARCO pendientes que ya vencieron o vencen pronto; solo para el administrador. */
async function arcoAlert(timeZone: string) {
  const pending = await apiFetch<ArcoRequest[]>('/arco-requests?status=PENDING');
  const today = todayIn(timeZone);
  const tones = pending.map((request) => deadlineOf(request.dueOn, today).tone);
  return { overdue: tones.filter((tone) => tone === 'overdue').length, soon: tones.filter((tone) => tone === 'soon').length };
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export default async function HomePage() {
  const { user, tenant } = await getMe();
  const arco = hasRole(user.role, ARCO_ROLES) ? await arcoAlert(tenant.timezone) : null;

  return (
    <>
      <PageHeader title={`Hola, ${user.firstName}`} description={ROLE_LABELS[user.role]} />
      {arco && (arco.overdue > 0 || arco.soon > 0) && (
        <Alert variant={arco.overdue > 0 ? 'destructive' : 'default'} className="mb-4">
          <ClockAlertIcon />
          <AlertTitle>Solicitudes ARCO por atender</AlertTitle>
          <AlertDescription>
            <p>
              {[
                arco.overdue > 0 && plural(arco.overdue, 'vencida', 'vencidas'),
                arco.soon > 0 && plural(arco.soon, 'por vencer', 'por vencer'),
              ].filter(Boolean).join(' y ')}
              . La ley da 20 días hábiles para responder al titular.
            </p>
            <Link href="/solicitudes-arco" className="font-medium underline">Ver solicitudes</Link>
          </AlertDescription>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Accesos rápidos</CardTitle>
          <CardDescription>Lo que más se usa en el día.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {hasRole(user.role, AGENDA_ROLES) && (
            <Button asChild variant="outline"><Link href="/agenda">Ver disponibilidad</Link></Button>
          )}
          <Button asChild variant="outline"><Link href="/pacientes">Ver pacientes</Link></Button>
          {hasRole(user.role, PATIENT_RECORD_ROLES) && (
            <Button asChild><Link href="/pacientes/nuevo">Registrar paciente</Link></Button>
          )}
        </CardContent>
      </Card>
    </>
  );
}
