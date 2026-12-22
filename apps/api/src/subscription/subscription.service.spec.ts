import { BadGatewayException, BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { publicPrisma, type PrismaClient, type Tenant, type User } from '@medicalos/db';
import Stripe from 'stripe';
import type { ApiConfig } from '../config/api-config';
import type { TenantDirectoryService } from '../tenancy/tenant-directory.service';
import { SubscriptionService } from './subscription.service';

jest.mock('@medicalos/db', () => ({ publicPrisma: { tenant: { findUnique: jest.fn(), update: jest.fn() } } }));

const update     = publicPrisma.tenant.update as jest.Mock;
const findUnique = publicPrisma.tenant.findUnique as jest.Mock;

const NOW    = new Date('2027-01-05T18:00:00Z');
const PERIOD = 1_800_000_000;
const SECRET = 'whsec_prueba';
const user   = { email: 'laura@clinica.mx' } as User;
const clinic = (overrides: Partial<Tenant> = {}) => ({
  id: 't1', slug: 'sonrisa', name: 'Clínica Sonrisa', status: 'TRIALING', plan: 'CLINICA', timezone: 'America/Mexico_City',
  trialEndsAt: new Date('2027-01-15T18:00:00Z'), stripeCustomerId: 'cus_1', stripeSubscriptionId: null, paidUntil: null, ...overrides,
}) as Tenant;

const stripeSubscription = (status: string, overrides: Record<string, unknown> = {}, plan = 'CLINICA', interval = 'month') => ({
  id: 'sub_1', status, cancel_at: null, cancel_at_period_end: false, discounts: [], ...overrides,
  items: { data: [{ id: 'si_1', current_period_end: PERIOD, price: { id: `price_${plan.toLowerCase()}_${interval}`, unit_amount: 99_900, metadata: { plan }, recurring: { interval } } }] },
});

function setup(subscriptions: unknown[] = [], usage = { doctors: 1, branches: 1 }) {
  const real   = new Stripe('sk_test_x');
  const stripe = {
    webhooks:      real.webhooks,
    subscriptions: { list: jest.fn().mockResolvedValue({ data: subscriptions }) },
    customers:     { create: jest.fn().mockResolvedValue({ id: 'cus_new' }) },
    prices:        { list: jest.fn(({ lookup_keys: [key] }: { lookup_keys: string[] }) => Promise.resolve({ data: [{ id: key.replace('medicalos', 'price') }] })) },
    checkout:      { sessions: {
      list:   jest.fn().mockResolvedValue({ data: [{ id: 'cs_old' }] }),
      expire: jest.fn().mockResolvedValue({}),
      create: jest.fn().mockResolvedValue({ url: 'https://checkout.stripe.com/x' }),
    } },
    billingPortal: {
      configurations: { list: jest.fn().mockResolvedValue({ data: [
        { id: 'bpc_manage', metadata: { medicalos_portal: 'manage' } }, { id: 'bpc_change', metadata: { medicalos_portal: 'change' } },
      ] }) },
      sessions: { create: jest.fn().mockResolvedValue({ url: 'https://billing.stripe.com/x' }) },
    },
  };
  const directory = { invalidate: jest.fn() };
  const config    = { appUrl: 'https://medicalos.mx', stripe: { secretKey: 'sk_test_x', webhookSecret: SECRET } } as ApiConfig;
  const service   = new SubscriptionService(stripe as unknown as Stripe, config, directory as unknown as TenantDirectoryService);
  const db        = {
    provider: { count: jest.fn().mockResolvedValue(usage.doctors) }, branch: { count: jest.fn().mockResolvedValue(usage.branches) },
  } as unknown as PrismaClient;
  return { stripe, directory, service, db, config };
}

async function caught(promise: Promise<unknown>) {
  return promise.then(() => { throw new Error('debió fallar'); }, (error: { getResponse?: () => object }) => error);
}

beforeEach(() => { update.mockReset().mockResolvedValue({}); findUnique.mockReset(); });

describe('contratar un plan', () => {
  it('abre la página de pago con los días de prueba que faltan y cierra la que estuviera abierta', async () => {
    const { service, stripe, db } = setup();
    await expect(service.choosePlan(db, clinic(), user, { plan: 'PRO', interval: 'year' }, NOW)).resolves.toEqual({ id: 't1', url: 'https://checkout.stripe.com/x' });
    expect(stripe.checkout.sessions.expire).toHaveBeenCalledWith('cs_old');
    expect(stripe.checkout.sessions.create.mock.calls[0][0]).toMatchObject({
      mode: 'subscription', customer: 'cus_1', line_items: [{ price: 'price_pro_year', quantity: 1 }],
      subscription_data: { trial_period_days: 10 },
      success_url: 'https://sonrisa.medicalos.mx/configuracion/plan?pago=listo', cancel_url: 'https://sonrisa.medicalos.mx/configuracion/plan',
    });
  });

  it.each([
    ['el último día de prueba', { trialEndsAt: NOW }],
    ['con la prueba vencida', { trialEndsAt: new Date('2026-12-01T18:00:00Z') }],
    ['si la suscripción anterior terminó', { status: 'CANCELLED' as const }],
  ])('%s cobra desde hoy', async (_, overrides) => {
    const { service, stripe, db } = setup();
    await service.choosePlan(db, clinic(overrides), user, { plan: 'CLINICA', interval: 'month' }, NOW);
    expect(stripe.checkout.sessions.create.mock.calls[0][0].subscription_data).not.toHaveProperty('trial_period_days');
  });

  it('conserva los días que ya pagó por fuera, y desde ahí manda Stripe', async () => {
    const paid = clinic({ status: 'ACTIVE', paidUntil: new Date('2027-01-10') });
    const { service, stripe, db } = setup();
    await service.choosePlan(db, paid, user, { plan: 'CLINICA', interval: 'month' }, NOW);
    expect(stripe.checkout.sessions.create.mock.calls[0][0].subscription_data.trial_period_days).toBe(6);

    await setup([stripeSubscription('trialing')]).service.current({ ...paid, stripeSubscriptionId: 'sub_1' });
    expect(update.mock.calls[0][0].data).toMatchObject({ status: 'ACTIVE', paidUntil: null });
  });

  it('la primera vez crea al cliente y lo guarda en la clínica', async () => {
    const { service, stripe, db } = setup();
    await service.choosePlan(db, clinic({ stripeCustomerId: null }), user, { plan: 'STARTER', interval: 'month' }, NOW);
    expect(stripe.customers.create.mock.calls[0][1]).toEqual({ idempotencyKey: 'medicalos-customer-t1' });
    expect(update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { stripeCustomerId: 'cus_new' } });
  });

  it('con suscripción confirma el cambio en vez de vender una segunda', async () => {
    const { service, stripe, db } = setup([stripeSubscription('canceled'), stripeSubscription('active')]);
    await expect(service.choosePlan(db, clinic(), user, { plan: 'PRO', interval: 'month' }, NOW)).resolves.toMatchObject({ url: 'https://billing.stripe.com/x' });
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    expect(stripe.billingPortal.sessions.create.mock.calls[0][0]).toMatchObject({
      configuration: 'bpc_change',
      flow_data: { subscription_update_confirm: { subscription: 'sub_1', items: [{ id: 'si_1', price: 'price_pro_month' }] } },
    });
    expect((await caught(service.choosePlan(db, clinic(), user, { plan: 'CLINICA', interval: 'month' }, NOW))).getResponse!()).toMatchObject({ code: 'SAME_PLAN' });
  });

  it.each([[{ doctors: 2, branches: 1 }], [{ doctors: 1, branches: 2 }]])('no deja contratar un plan que no alcanza: %o', async (usage) => {
    const { service, stripe, db } = setup([], usage);
    const error = await caught(service.choosePlan(db, clinic(), user, { plan: 'STARTER', interval: 'month' }, NOW));
    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse!()).toMatchObject({ code: 'PLAN_TOO_SMALL', ...usage });
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    await expect(service.choosePlan(db, clinic(), user, { plan: 'CLINICA', interval: 'month' }, NOW)).resolves.toBeDefined();
  });

  it('503 sin Stripe configurado y 502, sin el detalle, si Stripe falla', async () => {
    const { config, directory, db, service, stripe } = setup();
    const off = new SubscriptionService(null, { ...config, stripe: undefined }, directory as unknown as TenantDirectoryService);
    await expect(off.choosePlan(db, clinic(), user, { plan: 'PRO', interval: 'month' }, NOW)).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(off.current(clinic())).resolves.toEqual({ enabled: false, subscription: null });

    stripe.subscriptions.list.mockRejectedValue(new Error('Invalid API Key: sk_test_secreta'));
    const error = await caught(service.choosePlan(db, clinic(), user, { plan: 'PRO', interval: 'month' }, NOW));
    expect(error).toBeInstanceOf(BadGatewayException);
    expect(JSON.stringify(error.getResponse!())).not.toContain('sk_test');
  });
});

describe('estado de la clínica según Stripe', () => {
  it.each([
    ['trialing', 'ACTIVE'], ['active', 'ACTIVE'], ['past_due', 'PAST_DUE'], ['unpaid', 'CANCELLED'],
  ])('%s → %s', async (status, expected) => {
    const { service, directory } = setup([stripeSubscription(status, {}, 'PRO')]);
    await service.current(clinic());
    expect(update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { stripeSubscriptionId: 'sub_1', plan: 'PRO', status: expected, paidUntil: null } });
    expect(directory.invalidate).toHaveBeenCalledWith('sonrisa');
  });

  it('al terminar la suscripción queda CANCELLED y suelta su id, para poder reactivarla a mano', async () => {
    const { service } = setup([stripeSubscription('canceled')]);
    await service.current(clinic({ status: 'ACTIVE', stripeSubscriptionId: 'sub_1' }));
    expect(update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { stripeSubscriptionId: null, plan: 'CLINICA', status: 'CANCELLED', paidUntil: null } });
  });

  it.each([
    ['en prueba, con el pago a medias', clinic(), [stripeSubscription('incomplete')]],
    ['activada a mano', clinic({ status: 'ACTIVE' }), []],
    ['que paga por fuera', clinic({ status: 'ACTIVE', paidUntil: new Date('2027-01-10') }), []],
    ['ya al día', clinic({ status: 'ACTIVE', stripeSubscriptionId: 'sub_1' }), [stripeSubscription('active')]],
  ])('no toca a una clínica %s', async (_, tenant, subscriptions) => {
    await setup(subscriptions).service.current(tenant);
    expect(update).not.toHaveBeenCalled();
  });

  it('pagar no reactiva a una clínica suspendida a mano', async () => {
    await setup([stripeSubscription('active')]).service.current(clinic({ status: 'SUSPENDED' }));
    expect(update.mock.calls[0][0].data.status).toBe('SUSPENDED');
  });

  it.each([
    ['se renueva', {}, { renewsAt: '2027-01-15T08:00:00.000Z', endsAt: null }],
    ['cancelada al final del periodo', { cancel_at_period_end: true }, { renewsAt: null, endsAt: '2027-01-15T08:00:00.000Z' }],
    ['con descuento no dice cuánto', { discounts: ['di_1'] }, { price: null, renewsAt: '2027-01-15T08:00:00.000Z', endsAt: null }],
    ['cancelada con fecha', { cancel_at: PERIOD - 86_400 }, { renewsAt: null, endsAt: '2027-01-14T08:00:00.000Z' }],
  ])('fechas: %s', async (_, overrides, expected) => {
    const { subscription } = await setup([stripeSubscription('active', overrides, 'PRO', 'year')]).service.current(clinic());
    expect(subscription).toEqual({ plan: 'PRO', interval: 'year', price: 999, inTrial: false, paymentDue: false, ...expected });
  });
});

describe('avisos de Stripe', () => {
  const event = (type: string, object: object = { customer: 'cus_1', status: 'active' }) => Buffer.from(JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object } }));
  const sign  = (payload: Buffer, secret = SECRET) => new Stripe('sk_test_x').webhooks.generateTestHeaderString({ payload: payload.toString(), secret });

  it('ante un aviso atrasado cree a Stripe, no al aviso', async () => {
    const { service } = setup([stripeSubscription('past_due')]);
    findUnique.mockResolvedValue(clinic({ status: 'ACTIVE', stripeSubscriptionId: 'sub_1' }));
    const payload = event('customer.subscription.updated');
    await service.handleWebhook(payload, sign(payload));
    expect(findUnique).toHaveBeenCalledWith({ where: { stripeCustomerId: 'cus_1' } });
    expect(update.mock.calls[0][0].data.status).toBe('PAST_DUE');
  });

  it('rechaza firmas ajenas, ausentes o de otro contenido', async () => {
    const { service, stripe } = setup();
    const payload = event('customer.subscription.deleted');
    for (const [body, signature] of [[payload, sign(payload, 'whsec_otro')], [payload, undefined], [undefined, sign(payload)], [event('otro'), sign(payload)]] as const) {
      await expect(service.handleWebhook(body, signature)).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(stripe.subscriptions.list).not.toHaveBeenCalled();
  });

  it('ignora otros avisos y clientes desconocidos; si Stripe falla responde error para que lo reenvíe', async () => {
    const { service, stripe } = setup();
    const other = event('invoice.paid'), known = event('customer.subscription.updated');
    await service.handleWebhook(other, sign(other));
    expect(findUnique).not.toHaveBeenCalled();
    findUnique.mockResolvedValueOnce(null);
    await service.handleWebhook(known, sign(known));
    expect(stripe.subscriptions.list).not.toHaveBeenCalled();

    findUnique.mockResolvedValueOnce(clinic());
    stripe.subscriptions.list.mockRejectedValue(new Error('timeout'));
    await expect(service.handleWebhook(known, sign(known))).rejects.toBeInstanceOf(BadGatewayException);
  });
});
