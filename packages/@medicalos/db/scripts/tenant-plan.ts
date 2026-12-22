/**
 * Consulta o cambia a mano la suscripción de una clínica que no paga con Stripe.
 *
 * Uso:
 *   pnpm db:tenant:plan                                   lista las clínicas
 *   pnpm db:tenant:plan --slug clinicaabc                 muestra una
 *   pnpm db:tenant:plan --slug clinicaabc --extend 14     suma días de prueba (desde hoy si ya venció)
 *   pnpm db:tenant:plan --slug clinicaabc --activate      deja de estar en prueba
 *   … --plan STARTER|CLINICA|PRO                          cambia el plan (solo o con lo anterior)
 */
import { parseArgs } from 'node:util';
import { trialOf } from '@medicalos/types';
import { PrismaClient, type PlanType, type Tenant } from '../generated/public-client';

const PLANS: PlanType[] = ['STARTER', 'CLINICA', 'PRO'];
const MAX_DAYS = 365;
const DAY_MS   = 86_400_000;

function describe(tenant: Tenant): string {
  const trial = trialOf(tenant);
  const state = tenant.status !== 'TRIALING' ? tenant.status
    : !trial ? 'TRIALING, sin fecha límite'
    : trial.daysLeft < 0 ? `TRIALING, venció el ${trial.endsOn} (solo lectura)`
    : `TRIALING hasta el ${trial.endsOn} (quedan ${trial.daysLeft} días)`;
  return `${tenant.slug} · ${tenant.name} · ${tenant.plan} · ${state}`;
}

function readArgs() {
  const { values } = parseArgs({
    options: { slug: { type: 'string' }, extend: { type: 'string' }, activate: { type: 'boolean' }, plan: { type: 'string' } },
  });
  const plan   = values.plan?.toUpperCase() as PlanType | undefined;
  const extend = values.extend === undefined ? undefined : Number(values.extend);
  if (plan && !PLANS.includes(plan)) throw new Error(`Plan inválido. Usa ${PLANS.join(', ')}`);
  if (extend !== undefined && !(Number.isInteger(extend) && extend >= 1 && extend <= MAX_DAYS)) {
    throw new Error(`--extend debe ser un número de días entre 1 y ${MAX_DAYS}`);
  }
  if (extend !== undefined && values.activate) throw new Error('Usa --extend o --activate, no ambos');
  if (!values.slug && (plan || extend !== undefined || values.activate)) throw new Error('Falta --slug');
  return { slug: values.slug?.toLowerCase(), plan, extend, activate: values.activate };
}

async function main(): Promise<void> {
  const { slug, plan, extend, activate } = readArgs();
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
    if (!plan && extend === undefined && !activate) return;

    if (tenant.stripeSubscriptionId) throw new Error('Esta clínica paga con Stripe: su plan y su estado se cambian allá y llegan solos');
    // Extender no debe regresar a prueba a una clínica activa, ni reabrir una suspendida
    if (extend !== undefined && tenant.status !== 'TRIALING') throw new Error('Solo se extiende la prueba de una clínica en prueba');
    const updated = await db.tenant.update({
      where: { id: tenant.id },
      data:  {
        plan,
        ...(activate && { status: 'ACTIVE' }),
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
