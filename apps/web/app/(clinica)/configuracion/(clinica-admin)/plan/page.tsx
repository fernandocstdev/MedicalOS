import { BanIcon, CircleCheckIcon, CircleXIcon, ClockIcon, TriangleAlertIcon, type LucideIcon } from 'lucide-react';
import { PLAN_LABELS, type PlanType } from '@medicalos/types';
import { Fact, Facts } from '@/components/section';
import { StatusChip, type StatusTone } from '@/components/status-chip';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatLongDate, localDateOf } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { getMe, type Me } from '@/lib/session';
import { formatPrice, type Subscription } from '@/lib/subscription';
import { SettingsHeader } from '../../settings-parts';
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

const STATES = {
  active:    { icon: CircleCheckIcon,   tone: 'success', label: 'Activo' },
  trial:     { icon: ClockIcon,         tone: 'info',    label: 'En prueba' },
  due:       { icon: TriangleAlertIcon, tone: 'warning', label: 'Pago pendiente' },
  cancelled: { icon: CircleXIcon,       tone: 'neutral', label: 'Cancelado' },
  readOnly:  { icon: BanIcon,           tone: 'danger',  label: 'Solo lectura' },
} satisfies Record<string, { icon: LucideIcon; tone: StatusTone; label: string }>;

interface Summary {
  plan:   string;
  state:  keyof typeof STATES;
  /** La fecha que importa: renovación, fin de la prueba, vencimiento */
  date?:  { label: string; value: string };
  price?: string;
  /** Qué pasa después o qué hay que hacer */
  note?:  string;
}

function summaryOf({ status, plan, timezone, trial, paidPeriod, readOnly }: Me['tenant'], billing: Subscription | null): Summary {
  const subscription = billing?.subscription;
  const name = PLAN_LABELS[plan as PlanType];
  if (subscription) {
    const { interval, renewsAt, endsAt, inTrial, paymentDue } = subscription;
    const day   = (iso: string | null) => (iso ? formatLongDate(localDateOf(iso, timezone)) : '');
    const price = subscription.price === null ? 'Con descuento' : `${formatPrice(subscription.price)} al ${interval === 'month' ? 'mes' : 'año'}`;
    const base  = { plan: PLAN_LABELS[subscription.plan], price };
    if (paymentDue) return { ...base, state: 'due', note: 'No pudimos cobrar tu suscripción. Actualiza tu forma de pago para no perder el acceso.' };
    if (endsAt) return { ...base, state: 'cancelled', date: { label: 'Termina', value: day(endsAt) }, note: 'Puedes seguir trabajando hasta ese día; después, la clínica quedará en solo lectura.' };
    if (inTrial) return { ...base, state: 'trial', date: { label: 'Primer cobro', value: day(renewsAt) } };
    return { ...base, state: 'active', date: { label: 'Se renueva', value: day(renewsAt) } };
  }
  if (readOnly) {
    return {
      plan: name, state: 'readOnly',
      date: trial ? { label: 'La prueba terminó', value: formatLongDate(trial.endsOn) } : paidPeriod ? { label: 'El pago venció', value: formatLongDate(paidPeriod.paidUntil) } : undefined,
      note: `Tus expedientes siguen aquí y puedes consultarlos y descargarlos. Para volver a registrar pacientes, citas y cobros, ${paidPeriod ? 'renueva tu plan' : 'contrata un plan'}.`,
    };
  }
  if (trial) {
    const left = trial.daysLeft === 0 ? 'hoy' : trial.daysLeft === 1 ? 'mañana' : `quedan ${trial.daysLeft} días`;
    return {
      plan: name, state: 'trial', date: { label: 'La prueba termina', value: `${formatLongDate(trial.endsOn)} (${left})` },
      note: `${billing?.enabled ? 'Si contratas antes, no se te cobra hasta ese día. ' : ''}Si no contratas, no se borra nada: la clínica queda en solo lectura.`,
    };
  }
  if (paidPeriod) {
    const until = formatLongDate(paidPeriod.paidUntil);
    return paidPeriod.daysLeft < 0
      ? { plan: name, state: 'due', date: { label: 'El pago venció', value: until }, note: `Renueva a más tardar el ${formatLongDate(paidPeriod.graceEndsOn)}; después, la clínica quedará en solo lectura.` }
      : { plan: name, state: 'active', date: { label: 'Pagado hasta', value: until } };
  }
  return status === 'TRIALING' ? { plan: name, state: 'trial', note: 'Tu prueba no tiene fecha límite.' } : { plan: name, state: 'active' };
}

/** Plan de la clínica: qué tiene, hasta cuándo, y contratar o cambiar. El pago ocurre en las páginas de Stripe. */
export default async function PlanPage({ searchParams }: { searchParams: Promise<{ pago?: string }> }) {
  // Primero la suscripción: al consultarla la API pone al día a la clínica. Sin `getMe`, que quizá ya la leyó antes
  const billing = await readSubscription();
  const [{ tenant }, { pago }] = await Promise.all([apiFetch<Me>('/me'), searchParams]);
  const subscription = billing?.subscription ?? null;
  const { plan, state, date, price, note } = summaryOf(tenant, billing);
  const support = process.env.SUPPORT_EMAIL?.trim();
  // Sin cobro en línea, contratar, renovar o cambiar de plan se pide a MedicalOS
  const request = tenant.paidPeriod ? 'renovar o cambiar de plan' : tenant.status === 'ACTIVE' ? 'cambiar de plan' : 'contratar';
  const subject = encodeURIComponent(`${tenant.name} (${tenant.slug}): ${request}`);

  return (
    <>
      <SettingsHeader title="Plan" description="Tu suscripción a MedicalOS." />
      {pago === 'listo' && (
        <Alert role="status">
          <AlertDescription>{subscription ? 'Listo, tu plan quedó actualizado.' : 'Estamos confirmando tu pago. Recarga la página en un momento.'}</AlertDescription>
        </Alert>
      )}
      {!billing && <Alert variant="destructive"><AlertDescription>No pudimos consultar tu suscripción. Intenta de nuevo en unos minutos.</AlertDescription></Alert>}

      <div>
        <Facts>
          <Fact label="Plan">{plan}</Fact>
          <Fact label="Estado"><StatusChip icon={STATES[state].icon} tone={STATES[state].tone}>{STATES[state].label}</StatusChip></Fact>
          {price && <Fact label="Precio">{price}</Fact>}
          {date && <Fact label={date.label}>{date.value}</Fact>}
        </Facts>
        {note && <p className="mt-3 max-w-prose text-muted-foreground">{note}</p>}
      </div>

      <PlanPicker current={subscription} canBuy={billing?.enabled ?? false} folded={subscription !== null || (tenant.status === 'ACTIVE' && !tenant.readOnly)}
        actions={subscription
          ? <PortalButton label={subscription.paymentDue ? 'Actualizar forma de pago' : 'Pagos y facturas'} primary={subscription.paymentDue} />
          : billing && !billing.enabled && (support
            ? <Button asChild><a href={`mailto:${support}?subject=${subject}`}>Escríbenos para {request}</a></Button>
            : <p className="text-muted-foreground">Contacta a tu asesor de MedicalOS para {request}.</p>)} />
    </>
  );
}
