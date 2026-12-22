/**
 * Consulta o cambia a mano la suscripción de una clínica que no paga con Stripe.
 *
 * Uso:
 *   pnpm db:tenant:plan                                   lista las clínicas
 *   pnpm db:tenant:plan --slug clinicaabc                 muestra una
 *   pnpm db:tenant:plan --slug clinicaabc --extend 14     suma días de prueba (desde hoy si ya venció)
 *   pnpm db:tenant:plan --slug clinicaabc --paid month    registra un pago: activa y suma un mes (o year, un año)
 *   pnpm db:tenant:plan --slug clinicaabc --until 2027-03-31   corrige a mano hasta qué día está pagada
 *   pnpm db:tenant:plan --slug clinicaabc --activate      la activa sin fecha de vencimiento
 *   … --plan STARTER|CLINICA|PRO                          cambia el plan (solo o con lo anterior)
 */
import { parseArgs } from 'node:util';
import { paidPeriodOf, paidUntilAfter, PAYMENT_GRACE_DAYS, trialOf, type BillingInterval } from '@medicalos/types';
import { PrismaClient, type PlanType, type Tenant } from '../generated/public-client';

const PLANS: PlanType[] = ['STARTER', 'CLINICA', 'PRO'];
const MAX_DAYS = 365;
const DAY_MS   = 86_400_000;

const days = (count: number) => (count === 0 ? 'termina hoy' : count === 1 ? 'queda 1 día' : `quedan ${count} días`);

function describe(tenant: Tenant): string {
  const trial = trialOf(tenant);
  const paid  = paidPeriodOf(tenant);
  const state = paid
    ? paid.daysLeft >= 0 ? `ACTIVE, pagada hasta el ${paid.paidUntil} (${days(paid.daysLeft)})`
      : paid.daysLeft >= -PAYMENT_GRACE_DAYS ? `ACTIVE, PAGO VENCIDO el ${paid.paidUntil} (puede trabajar hasta el ${paid.graceEndsOn})`
      : `ACTIVE, pago vencido el ${paid.paidUntil} (solo lectura)`
    : tenant.status === 'ACTIVE' ? (tenant.stripeSubscriptionId ? 'ACTIVE, paga con Stripe' : 'ACTIVE, sin fecha de vencimiento')
    : tenant.status !== 'TRIALING' ? tenant.status
    : !trial ? 'TRIALING, sin fecha límite'
    : trial.daysLeft < 0 ? `TRIALING, venció el ${trial.endsOn} (solo lectura)`
    : `TRIALING hasta el ${trial.endsOn} (${days(trial.daysLeft)})`;
  return `${tenant.slug} · ${tenant.name} · ${tenant.plan} · ${state}`;
}

/** Fecha de calendario real: `2027-02-30` no se acepta. */
function readDate(value: string): Date {
  const date = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error('--until debe ser una fecha como 2027-03-31');
  }
  return date;
}

function readArgs() {
  const { values } = parseArgs({
    options: {
      slug: { type: 'string' }, extend: { type: 'string' }, activate: { type: 'boolean' }, plan: { type: 'string' },
      paid: { type: 'string' }, until: { type: 'string' },
    },
  });
  const plan   = values.plan?.toUpperCase() as PlanType | undefined;
  const extend = values.extend === undefined ? undefined : Number(values.extend);
  if (plan && !PLANS.includes(plan)) throw new Error(`Plan inválido. Usa ${PLANS.join(', ')}`);
  if (extend !== undefined && !(Number.isInteger(extend) && extend >= 1 && extend <= MAX_DAYS)) {
    throw new Error(`--extend debe ser un número de días entre 1 y ${MAX_DAYS}`);
  }
  if (values.paid !== undefined && values.paid !== 'month' && values.paid !== 'year') throw new Error('--paid debe ser month o year');
  const until   = values.until === undefined ? undefined : readDate(values.until);
  const actions = [extend !== undefined, values.activate, values.paid !== undefined, until !== undefined].filter(Boolean).length;
  if (actions > 1) throw new Error('Usa solo una: --paid, --until, --activate o --extend');
  if (!values.slug && (plan || actions > 0)) throw new Error('Falta --slug');
  return { slug: values.slug?.toLowerCase(), plan, extend, activate: values.activate, paid: values.paid as BillingInterval | undefined, until, changes: Boolean(plan) || actions > 0 };
}

async function main(): Promise<void> {
  const { slug, plan, extend, activate, paid, until, changes } = readArgs();
  const db = new PrismaClient();
  try {
    if (!slug) {
      const tenants = await db.tenant.findMany({ orderBy: { createdAt: 'asc' } });
      console.log(tenants.length > 0 ? tenants.map(describe).join('\n') : 'No hay clínicas.');
      return;
    }
    const tenant = await db.tenant.findUnique({ where: { slug } });
    if (!tenant) throw new Error(`No existe la clínica "${slug}"`);
    console.log(describe(tenant));
    if (!changes) return;

    if (tenant.stripeSubscriptionId) throw new Error('Esta clínica paga con Stripe: su plan y su estado se cambian allá y llegan solos');
    // Extender no debe regresar a prueba a una clínica activa, ni reabrir una suspendida
    if (extend !== undefined && tenant.status !== 'TRIALING') throw new Error('Solo se extiende la prueba de una clínica en prueba');
    const paidUntil = until ?? (paid && new Date(paidUntilAfter(tenant, paid)));
    const updated = await db.tenant.update({
      where: { id: tenant.id },
      data:  {
        plan,
        ...(activate && { status: 'ACTIVE', paidUntil: null }),
        ...(paidUntil && { status: 'ACTIVE', paidUntil }),
        ...(extend !== undefined && { trialEndsAt: new Date(Math.max(Date.now(), tenant.trialEndsAt?.getTime() ?? 0) + extend * DAY_MS) }),
      },
    });
    console.log(`→ ${describe(updated)}`);
    console.log('La API puede tardar hasta 30 segundos en aplicarlo.');
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
