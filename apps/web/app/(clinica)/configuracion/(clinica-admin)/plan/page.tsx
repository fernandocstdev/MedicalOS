import { BanIcon, CircleCheckIcon, CircleXIcon, ClockIcon, TriangleAlertIcon, type LucideIcon } from 'lucide-react';
import { PLAN_LABELS, type PlanType } from '@medicalos/types';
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
  date?:  string;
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
    if (endsAt) return { ...base, state: 'cancelled', date: `Termina el ${day(endsAt)}`, note: 'Puedes seguir trabajando hasta ese día; después, la clínica quedará en solo lectura.' };
    if (inTrial) return { ...base, state: 'trial', date: `Primer cobro el ${day(renewsAt)}` };
    return { ...base, state: 'active', date: `Se renueva el ${day(renewsAt)}` };
  }
  if (readOnly) {
    return {
      plan: name, state: 'readOnly',
      date: trial ? `La prueba terminó el ${formatLongDate(trial.endsOn)}` : paidPeriod ? `El pago venció el ${formatLongDate(paidPeriod.paidUntil)}` : undefined,
      note: `Tus expedientes siguen aquí y puedes consultarlos y descargarlos. Para volver a registrar pacientes, citas y cobros, ${paidPeriod ? 'renueva tu plan' : 'contrata un plan'}.`,
    };
  }
  if (trial) {
    const left = trial.daysLeft === 0 ? 'hoy' : trial.daysLeft === 1 ? 'mañana' : `quedan ${trial.daysLeft} días`;
    return {
      plan: name, state: 'trial', date: `La prueba termina el ${formatLongDate(trial.endsOn)} (${left})`,
      note: `${billing?.enabled ? 'Si contratas antes, no se te cobra hasta ese día. ' : ''}Si no contratas, no se borra nada: la clínica queda en solo lectura.`,
    };
  }
  if (paidPeriod) {
    const until = formatLongDate(paidPeriod.paidUntil);
    return paidPeriod.daysLeft < 0
      ? { plan: name, state: 'due', date: `El pago venció el ${until}`, note: `Renueva a más tardar el ${formatLongDate(paidPeriod.graceEndsOn)}; después, la clínica quedará en solo lectura.` }
      : { plan: name, state: 'active', date: `Pagado hasta el ${until}` };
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
  const offline = billing !== null && !billing.enabled && !subscription;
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

      {/* `data-wide`: el panel le da más ancho a esta sección (settings-panel.tsx) */}
      <section data-wide aria-label="Tu plan de hoy" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl bg-muted px-4 py-3.5">
        <div className="min-w-0 flex-1 basis-72">
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-semibold">Plan {plan} <StatusChip icon={STATES[state].icon} tone={STATES[state].tone}>{STATES[state].label}</StatusChip></p>
          {(price || date) && <p className="mt-0.5 tabular-nums">{[price, date].filter(Boolean).join(' · ')}</p>}
          {note && <p className="mt-0.5 max-w-prose text-muted-foreground">{note}</p>}
        </div>
        {subscription
          ? <PortalButton label={subscription.paymentDue ? 'Actualizar forma de pago' : 'Pagos y facturas'} primary={subscription.paymentDue} />
          : offline && support && <Button asChild><a href={`mailto:${support}?subject=${subject}`}>Escríbenos para {request}</a></Button>}
      </section>

      <PlanPicker plan={subscription?.plan ?? tenant.plan} current={subscription} canBuy={billing?.enabled ?? false}
        hint={offline && !support ? `Contacta a tu asesor de MedicalOS para ${request}.` : undefined} />
    </>
  );
}
