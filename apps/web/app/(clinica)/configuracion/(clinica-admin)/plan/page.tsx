import { PLAN_LABELS, type PlanType } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatLongDate, localDateOf } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { getMe, type Me } from '@/lib/session';
import { formatPrice, type Subscription } from '@/lib/subscription';
import { PlanPicker } from './plan-picker';
import { PortalButton } from './portal-button';

/** `null` si no se pudo consultar a Stripe: la página se muestra igual, sin los botones de pago. */
async function readSubscription(): Promise<Subscription | null> {
  try {
    return await apiFetch<Subscription>('/subscription');
  } catch (error) {
    if (error instanceof ApiError && error.status >= 500) return null;
    throw error;
  }
}

function summaryOf({ status, plan, timezone, trial, paidPeriod, readOnly }: Me['tenant'], billing: Subscription | null): { title: string; detail: string } {
  const subscription = billing?.subscription;
  const day = (iso: string) => formatLongDate(localDateOf(iso, timezone));
  if (subscription) {
    const { interval, renewsAt, endsAt, inTrial, paymentDue } = subscription;
    const price = subscription.price === null ? null : `${formatPrice(subscription.price)} al ${interval === 'month' ? 'mes' : 'año'}`;
    return {
      title:  `Plan ${PLAN_LABELS[subscription.plan]}`,
      detail: paymentDue ? 'No pudimos cobrar tu suscripción. Actualiza tu forma de pago para no perder el acceso.'
        : endsAt ? `La suscripción está cancelada. Puedes seguir trabajando hasta el ${day(endsAt)}; después, la clínica quedará en solo lectura.`
        : inTrial ? `Sigues en tu prueba gratis. El primer cobro${price ? `, de ${price},` : ''} será el ${day(renewsAt!)}.`
        : `${price ?? 'Tienes un descuento'}. El próximo cobro será el ${day(renewsAt!)}.`,
    };
  }
  if (readOnly) {
    return {
      title:  trial ? `La prueba gratis terminó el ${formatLongDate(trial.endsOn)}`
        : paidPeriod ? `Tu pago venció el ${formatLongDate(paidPeriod.paidUntil)}`
        : 'La suscripción terminó',
      detail: `Tus expedientes siguen aquí y puedes consultarlos y descargarlos. Para volver a registrar pacientes, citas y cobros, ${paidPeriod ? 'renueva tu plan' : 'contrata un plan'}.`,
    };
  }
  if (trial) {
    return {
      title:  trial.daysLeft === 0 ? 'Tu prueba gratis termina hoy' : trial.daysLeft === 1 ? 'Tu prueba gratis termina mañana' : `Te quedan ${trial.daysLeft} días de prueba gratis`,
      detail: `Estás probando el plan ${PLAN_LABELS[plan as PlanType]} hasta el ${formatLongDate(trial.endsOn)}. ${billing?.enabled ? 'Si contratas antes, no se te cobra hasta ese día. ' : ''}Si no contratas, no se borra nada: la clínica queda en solo lectura.`,
    };
  }
  if (paidPeriod) {
    const until = formatLongDate(paidPeriod.paidUntil);
    return {
      title:  `Plan ${PLAN_LABELS[plan as PlanType]}`,
      detail: paidPeriod.daysLeft < 0
        ? `Tu pago venció el ${until}. Renueva a más tardar el ${formatLongDate(paidPeriod.graceEndsOn)}; después, la clínica quedará en solo lectura.`
        : `Pagado hasta el ${until}.`,
    };
  }
  return { title: `Plan ${PLAN_LABELS[plan as PlanType]}`, detail: status === 'TRIALING' ? 'Prueba sin fecha límite.' : 'Tu plan está activo.' };
}

/** Plan de la clínica: qué tiene, hasta cuándo, y contratar o cambiar. El pago ocurre en las páginas de Stripe. */
export default async function PlanPage({ searchParams }: { searchParams: Promise<{ pago?: string }> }) {
  // Primero la suscripción: al consultarla la API pone al día a la clínica. Sin `getMe`, que quizá ya la leyó antes
  const billing = await readSubscription();
  const [{ tenant }, { pago }] = await Promise.all([apiFetch<Me>('/me'), searchParams]);
  const subscription = billing?.subscription ?? null;
  const { title, detail } = summaryOf(tenant, billing);
  const support = process.env.SUPPORT_EMAIL?.trim();
  // Sin cobro en línea, contratar, renovar o cambiar de plan se pide a MedicalOS
  const request = tenant.paidPeriod ? 'renovar o cambiar de plan' : tenant.status === 'ACTIVE' ? 'cambiar de plan' : 'contratar';
  const subject = encodeURIComponent(`${tenant.name} (${tenant.slug}): ${request}`);

  return (
    <div className="max-w-5xl">
      <PageHeader title="Plan" description="Tu suscripción a MedicalOS." />
      <div className="flex flex-col gap-8">
        {pago === 'listo' && (
          <Alert role="status">
            <AlertDescription>{subscription ? 'Listo, tu plan quedó actualizado.' : 'Estamos confirmando tu pago. Recarga la página en un momento.'}</AlertDescription>
          </Alert>
        )}
        {!billing && <Alert variant="destructive"><AlertDescription>No pudimos consultar tu suscripción. Intenta de nuevo en unos minutos.</AlertDescription></Alert>}

        <Card>
          <CardHeader>
            <CardTitle><h2>{title}</h2></CardTitle>
            <CardDescription>{detail}</CardDescription>
          </CardHeader>
          {subscription && (
            <CardContent>
              <PortalButton label={subscription.paymentDue ? 'Actualizar forma de pago' : 'Forma de pago, recibos y cancelación'} primary={subscription.paymentDue} />
            </CardContent>
          )}
          {billing && !billing.enabled && (
            <CardContent>
              {support
                ? <Button asChild><a href={`mailto:${support}?subject=${subject}`}>Escríbenos para {request}</a></Button>
                : <p>Contacta a tu asesor de MedicalOS para {request}.</p>}
            </CardContent>
          )}
        </Card>

        <PlanPicker current={subscription} canBuy={billing?.enabled ?? false} />
      </div>
    </div>
  );
}
