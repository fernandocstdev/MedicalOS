import { PLAN_LABELS, PLAN_LIMITS, type PlanType } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatLongDate } from '@/lib/agenda';
import { getMe } from '@/lib/session';

const STATUS_LABELS: Record<string, string> = { TRIALING: 'Prueba gratis', ACTIVE: 'Activo', PAST_DUE: 'Pago pendiente' };

const limit = (value: number) => (Number.isFinite(value) ? value.toLocaleString('es-MX') : 'Sin límite');

/** Plan de la clínica, hasta cuándo dura la prueba y cómo activarla. Mientras no haya cobro en línea, por correo. */
export default async function PlanPage() {
  const { tenant } = await getMe();
  const { trial, readOnly } = tenant;
  const limits  = PLAN_LIMITS[tenant.plan as PlanType];
  const support = process.env.SUPPORT_EMAIL?.trim();
  const subject = encodeURIComponent(`Activar ${tenant.name} (${tenant.slug})`);

  const rows = [
    { label: 'Estado', value: readOnly ? 'Prueba terminada · Solo lectura' : STATUS_LABELS[tenant.status] ?? tenant.status },
    ...(trial ? [{ label: readOnly ? 'Terminó el' : 'Último día de prueba', value: formatLongDate(trial.endsOn) }] : []),
    { label: 'Médicos', value: limit(limits.maxDoctors) },
    { label: 'Pacientes activos', value: limit(limits.maxPatients) },
    { label: 'Sucursales activas', value: limit(limits.maxBranches) },
  ];

  return (
    <div className="max-w-2xl">
      <PageHeader title="Plan" description="Lo que incluye tu suscripción a MedicalOS." />
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader><CardTitle><h2>{PLAN_LABELS[tenant.plan as PlanType]}</h2></CardTitle></CardHeader>
          <CardContent>
            <dl className="flex flex-col divide-y">
              {rows.map(({ label, value }) => (
                <div key={label} className="flex flex-wrap justify-between gap-x-4 py-2 first:pt-0 last:pb-0">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        {trial && (
          <Card>
            <CardHeader>
              <CardTitle><h2>{readOnly ? 'Activa tu clínica' : 'Al terminar la prueba'}</h2></CardTitle>
              <CardDescription>
                {readOnly
                  ? 'Tus expedientes siguen aquí y puedes consultarlos y descargarlos. Para volver a registrar pacientes, citas y cobros, activa tu plan.'
                  : 'No se borra nada: podrás consultar y descargar tus expedientes, pero no registrar pacientes, citas ni cobros hasta activar tu plan.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {support
                ? <Button asChild><a href={`mailto:${support}?subject=${subject}`}>Escríbenos para activarla</a></Button>
                : <p>Contacta a tu asesor de MedicalOS para activarla.</p>}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
