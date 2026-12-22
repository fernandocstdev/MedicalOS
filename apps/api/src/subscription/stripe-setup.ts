/**
 * Crea o pone al día en Stripe los productos, precios y páginas que usa la suscripción. Se puede repetir.
 *
 * Uso: pnpm stripe:setup            con la llave de prueba (sk_test_…) de `.env`
 *      pnpm stripe:setup --live     confirma que la llave es la real (sk_live_…)
 *
 * Si cambió un precio de `PLAN_PRICES`, crea el nuevo para las próximas contrataciones; quien ya paga conserva el suyo.
 */
import { PLAN_LABELS, PLAN_PRICES, type BillingInterval, type PlanType } from '@medicalos/types';
import Stripe from 'stripe';
import { PORTAL_KEY, priceLookupKey, type PortalKind } from './stripe-catalog';

const INTERVALS: BillingInterval[] = ['month', 'year'];

async function ensureProduct(stripe: Stripe, plan: `${PlanType}`): Promise<string> {
  const id = `medicalos_${plan.toLowerCase()}`;
  const existing = await stripe.products.retrieve(id).catch((error: unknown) => {
    if (error instanceof Stripe.errors.StripeError && error.code === 'resource_missing') return null;
    throw error;
  });
  if (!existing) await stripe.products.create({ id, name: `MedicalOS ${PLAN_LABELS[plan]}`, metadata: { plan } });
  return id;
}

async function ensurePrice(stripe: Stripe, product: string, plan: `${PlanType}`, interval: BillingInterval): Promise<string> {
  const lookup_key  = priceLookupKey(plan, interval);
  const unit_amount = PLAN_PRICES[plan as PlanType][interval] * 100;
  const { data: [current] } = await stripe.prices.list({ lookup_keys: [lookup_key], active: true, limit: 1 });
  if (current?.unit_amount === unit_amount) return current.id;

  const price = await stripe.prices.create({
    product, unit_amount, lookup_key, currency: 'mxn', recurring: { interval }, tax_behavior: 'inclusive',
    transfer_lookup_key: true, metadata: { plan },
  });
  console.log(`${lookup_key}: $${unit_amount / 100} MXN${current ? ` (antes $${(current.unit_amount ?? 0) / 100})` : ''}`);
  return price.id;
}

async function ensurePortal(stripe: Stripe, kind: PortalKind, features: Stripe.BillingPortal.ConfigurationCreateParams.Features): Promise<void> {
  const { data } = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  const existing = data.find(({ metadata }) => metadata?.[PORTAL_KEY] === kind);
  if (existing) await stripe.billingPortal.configurations.update(existing.id, { features });
  else await stripe.billingPortal.configurations.create({ features, metadata: { [PORTAL_KEY]: kind } });
}

async function main(): Promise<void> {
  const key  = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error('Falta STRIPE_SECRET_KEY en .env');
  const live = !/^(sk|rk)_test_/.test(key);
  if (live !== process.argv.includes('--live')) {
    throw new Error(live ? 'La llave es la real: repite con --live si es lo que quieres' : 'La llave es de prueba: quita --live');
  }

  const stripe = new Stripe(key);
  const products = [];
  for (const plan of Object.keys(PLAN_PRICES) as `${PlanType}`[]) {
    const product = await ensureProduct(stripe, plan);
    const prices  = [];
    for (const interval of INTERVALS) prices.push(await ensurePrice(stripe, product, plan, interval));
    products.push({ product, prices });
  }

  await ensurePortal(stripe, 'manage', {
    payment_method_update: { enabled: true },
    invoice_history:       { enabled: true },
    customer_update:       { enabled: true, allowed_updates: ['name', 'email', 'address', 'tax_id'] },
    subscription_cancel:   { enabled: true, mode: 'at_period_end' },
  });
  // Sin cancelar ni elegir otro plan: se entra directo a confirmar el que ya validó la API
  await ensurePortal(stripe, 'change', {
    payment_method_update: { enabled: true },
    subscription_update: {
      enabled: true, default_allowed_updates: ['price'], products, proration_behavior: 'always_invoice', trial_update_behavior: 'continue_trial',
    },
  });
  console.log(`Listo en modo ${live ? 'real' : 'de prueba'}: 3 planes, 6 precios y 2 páginas de cliente.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
