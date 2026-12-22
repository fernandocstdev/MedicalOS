import {
  BadGatewayException, BadRequestException, ConflictException, Inject, Injectable, Logger, ServiceUnavailableException,
} from '@nestjs/common';
import { publicPrisma, type PrismaClient, type Tenant, type User } from '@medicalos/db';
import { paidPeriodOf, PLAN_LIMITS, trialOf, type BillingInterval, type PlanType } from '@medicalos/types';
import type { ChoosePlanInput } from '@medicalos/validations';
import Stripe from 'stripe';
import { countActiveBranches, countActiveDoctors } from '../common/plan-limits';
import { tenantPortalUrl } from '../common/portal-url';
import { API_CONFIG, type ApiConfig } from '../config/api-config';
import { TenantDirectoryService } from '../tenancy/tenant-directory.service';
import { PORTAL_KEY, priceLookupKey, type PortalKind } from './stripe-catalog';
import { STRIPE, type StripeClient } from './stripe.provider';

export interface SubscriptionDto {
  /** Hay cobro en línea; sin él, el plan se activa a mano */
  enabled:      boolean;
  subscription: {
    plan:       `${PlanType}`;
    interval:   BillingInterval;
    /** Lo que paga cada periodo, que puede no ser el precio de hoy; `null` si tiene un descuento */
    price:      number | null;
    /** Próximo cobro; `null` si ya no se renueva */
    renewsAt:   string | null;
    /** Cuándo termina, si se canceló */
    endsAt:     string | null;
    /** Aún no se cobra: siguen corriendo los días de prueba */
    inTrial:    boolean;
    paymentDue: boolean;
  } | null;
}

/** Suscripciones que todavía se pueden cobrar o cambiar. `incomplete` no cuenta: su primer pago nunca pasó. */
const OPEN_STATUSES = new Set(['trialing', 'active', 'past_due', 'unpaid', 'paused']);
const PLAN_PATH     = '/configuracion/plan';
const LOCALE        = 'es-419';

const isoDate = (seconds: number) => new Date(seconds * 1000).toISOString();
const isPlan  = (value: string | undefined): value is `${PlanType}` => value !== undefined && value in PLAN_LIMITS;

/** Con pagos pendientes se sigue trabajando mientras Stripe reintenta; si se rinde, queda en solo lectura. */
function tenantStatusFor(status: Stripe.Subscription.Status): 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' {
  if (status === 'active' || status === 'trialing') return 'ACTIVE';
  return status === 'past_due' ? 'PAST_DUE' : 'CANCELLED';
}

/**
 * Suscripción de la clínica en Stripe. Stripe es la fuente de verdad: ante cualquier aviso se consulta el estado
 * actual en vez de creerle al contenido, así no importa si los avisos llegan repetidos o en desorden.
 */
@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(
    @Inject(STRIPE)     private readonly client: StripeClient,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    private readonly tenantDirectory: TenantDirectoryService,
  ) {}

  /** Suscripción vigente. También pone al día a la clínica, por si un aviso de Stripe se perdió o no ha llegado. */
  async current(tenant: Tenant): Promise<SubscriptionDto> {
    if (!this.client) return { enabled: false, subscription: null };
    if (!tenant.stripeCustomerId) return { enabled: true, subscription: null };

    const subscription = await this.call(() => this.sync(tenant));
    const item = subscription?.items.data[0];
    const plan = item?.price.metadata.plan;
    if (!subscription || !item || !isPlan(plan)) return { enabled: true, subscription: null };

    const endsAt = subscription.cancel_at ?? (subscription.cancel_at_period_end ? item.current_period_end : null);
    return {
      enabled: true,
      subscription: {
        plan,
        interval:   item.price.recurring?.interval === 'year' ? 'year' : 'month',
        price:      item.price.unit_amount !== null && subscription.discounts.length === 0 ? item.price.unit_amount / 100 : null,
        renewsAt:   endsAt === null ? isoDate(item.current_period_end) : null,
        endsAt:     endsAt === null ? null : isoDate(endsAt),
        inTrial:    subscription.status === 'trialing',
        paymentDue: tenantStatusFor(subscription.status) !== 'ACTIVE',
      },
    };
  }

  /**
   * Página de Stripe para contratar el plan o, si ya hay suscripción, para confirmar el cambio con su diferencia.
   * 409 `PLAN_TOO_SMALL` si hoy se usan más médicos o sucursales de los que permite el plan elegido.
   */
  async choosePlan(db: PrismaClient, tenant: Tenant, user: User, { plan, interval }: ChoosePlanInput, now = new Date()): Promise<{ id: string; url: string }> {
    const stripe = this.stripe();
    await this.assertFits(db, plan as PlanType);

    return this.call(async () => {
      const customer = tenant.stripeCustomerId ?? await this.createCustomer(stripe, tenant, user);
      const open     = await this.openSubscription(stripe, customer);
      const price    = await this.priceId(stripe, plan, interval);
      if (open) return { id: tenant.id, url: await this.confirmChange(stripe, tenant, customer, open, price) };

      // Una página de pago abierta en otra pestaña dejaría pagar dos suscripciones
      const pending = await stripe.checkout.sessions.list({ customer, status: 'open', limit: 100 });
      await Promise.all(pending.data.map(({ id }) => stripe.checkout.sessions.expire(id)));

      // Contratar antes de tiempo no quita los días de prueba, ni los que ya pagó por fuera, que faltan
      const paid     = paidPeriodOf(tenant, now);
      const daysLeft = paid ? paid.daysLeft + 1 : trialOf(tenant, now)?.daysLeft ?? 0;
      const session  = await stripe.checkout.sessions.create({
        mode:                  'subscription',
        customer,
        locale:                LOCALE,
        line_items:            [{ price, quantity: 1 }],
        allow_promotion_codes: true,
        subscription_data:     { metadata: { tenantId: tenant.id }, ...(daysLeft > 0 && { trial_period_days: daysLeft }) },
        success_url:           this.planUrl(tenant, '?pago=listo'),
        cancel_url:            this.planUrl(tenant),
      });
      if (!session.url) throw new Error('Stripe returned a checkout session without URL');
      return { id: tenant.id, url: session.url };
    });
  }

  /** Portal de Stripe: forma de pago, facturas y cancelar. */
  async portal(tenant: Tenant): Promise<{ id: string; url: string }> {
    const stripe   = this.stripe();
    const customer = tenant.stripeCustomerId;
    if (!customer) throw new ConflictException({ code: 'NO_SUBSCRIPTION', message: 'The clinic has no subscription' });
    return this.call(async () => {
      const session = await stripe.billingPortal.sessions.create({
        customer, locale: LOCALE, configuration: await this.portalId(stripe, 'manage'), return_url: this.planUrl(tenant),
      });
      return { id: tenant.id, url: session.url };
    });
  }

  /** Aviso de Stripe. 400 si la firma no es válida; los que no son de suscripciones se ignoran. */
  async handleWebhook(payload: Buffer | undefined, signature: string | undefined): Promise<void> {
    const stripe = this.stripe();
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(payload ?? '', signature ?? '', this.config.stripe!.webhookSecret);
    } catch {
      throw new BadRequestException('Invalid Stripe signature');
    }
    if (!event.type.startsWith('customer.subscription.')) return;

    const { customer } = event.data.object as Stripe.Subscription;
    const tenant = await publicPrisma.tenant.findUnique({ where: { stripeCustomerId: typeof customer === 'string' ? customer : customer.id } });
    if (!tenant) return this.logger.warn(`Stripe event ${event.id} is for an unknown customer`);
    // Si falla, la respuesta es un error y Stripe vuelve a enviar el aviso
    await this.call(() => this.sync(tenant));
  }

  /** Copia a la clínica el plan y el estado que tiene hoy en Stripe. */
  private async sync(tenant: Tenant): Promise<Stripe.Subscription | null> {
    const subscription = await this.openSubscription(this.stripe(), tenant.stripeCustomerId!);
    // Sin suscripción solo se toca a la que tenía una: no a las que están en prueba o se activaron a mano
    if (!subscription && !tenant.stripeSubscriptionId) return null;

    const plan = subscription?.items.data[0]?.price.metadata.plan;
    if (subscription && !isPlan(plan)) this.logger.error(`Subscription ${subscription.id} has a price without a MedicalOS plan`);
    const data = {
      stripeSubscriptionId: subscription?.id ?? null,
      plan:                 isPlan(plan) ? plan : tenant.plan,
      // Una clínica suspendida a mano no se reactiva sola por pagar
      status:               tenant.status === 'SUSPENDED' ? tenant.status : subscription ? tenantStatusFor(subscription.status) : 'CANCELLED' as const,
      // Desde que paga en línea, manda Stripe
      paidUntil:            null,
    };
    if (data.stripeSubscriptionId === tenant.stripeSubscriptionId && data.plan === tenant.plan && data.status === tenant.status && !tenant.paidUntil) return subscription;

    await publicPrisma.tenant.update({ where: { id: tenant.id }, data });
    this.tenantDirectory.invalidate(tenant.slug);
    this.logger.log(`Clinic "${tenant.slug}": ${tenant.plan} ${tenant.status} → ${data.plan} ${data.status}`);
    return subscription;
  }

  private async openSubscription(stripe: Stripe, customer: string): Promise<Stripe.Subscription | null> {
    const { data } = await stripe.subscriptions.list({ customer, status: 'all', limit: 100 });
    return data.find(({ status }) => OPEN_STATUSES.has(status)) ?? null;
  }

  private async createCustomer(stripe: Stripe, tenant: Tenant, user: User): Promise<string> {
    const { id } = await stripe.customers.create(
      { name: tenant.name, email: user.email, preferred_locales: [LOCALE], metadata: { tenantId: tenant.id, slug: tenant.slug } },
      // Dos clics seguidos no crean dos clientes
      { idempotencyKey: `medicalos-customer-${tenant.id}` },
    );
    await publicPrisma.tenant.update({ where: { id: tenant.id }, data: { stripeCustomerId: id } });
    this.tenantDirectory.invalidate(tenant.slug);
    return id;
  }

  private async confirmChange(stripe: Stripe, tenant: Tenant, customer: string, subscription: Stripe.Subscription, price: string): Promise<string> {
    const [item] = subscription.items.data;
    if (item.price.id === price) throw new ConflictException({ code: 'SAME_PLAN', message: 'The clinic already has that plan' });
    const { url } = await stripe.billingPortal.sessions.create({
      customer, locale: LOCALE, configuration: await this.portalId(stripe, 'change'), return_url: this.planUrl(tenant),
      flow_data: {
        type: 'subscription_update_confirm',
        subscription_update_confirm: { subscription: subscription.id, items: [{ id: item.id, price, quantity: 1 }] },
        after_completion: { type: 'redirect', redirect: { return_url: this.planUrl(tenant, '?pago=listo') } },
      },
    });
    return url;
  }

  private async assertFits(db: PrismaClient, plan: PlanType): Promise<void> {
    const [doctors, branches] = await Promise.all([countActiveDoctors(db), countActiveBranches(db)]);
    const { maxDoctors, maxBranches } = PLAN_LIMITS[plan];
    if (doctors > maxDoctors || branches > maxBranches) {
      throw new ConflictException({ code: 'PLAN_TOO_SMALL', message: 'The clinic uses more than that plan allows', doctors, branches });
    }
  }

  private async priceId(stripe: Stripe, plan: `${PlanType}`, interval: BillingInterval): Promise<string> {
    const key = priceLookupKey(plan, interval);
    const { data: [price] } = await stripe.prices.list({ lookup_keys: [key], active: true, limit: 1 });
    if (!price) throw new Error(`Missing Stripe price ${key}: run pnpm stripe:setup`);
    return price.id;
  }

  private async portalId(stripe: Stripe, kind: PortalKind): Promise<string> {
    const { data } = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
    const found = data.find(({ metadata }) => metadata?.[PORTAL_KEY] === kind);
    if (!found) throw new Error(`Missing Stripe portal "${kind}": run pnpm stripe:setup`);
    return found.id;
  }

  private planUrl(tenant: Tenant, query = ''): string {
    return tenantPortalUrl(this.config.appUrl, tenant.slug, `${PLAN_PATH}${query}`);
  }

  private stripe(): Stripe {
    if (!this.client) throw new ServiceUnavailableException({ code: 'BILLING_DISABLED', message: 'Online billing is not configured' });
    return this.client;
  }

  /** Un fallo de Stripe responde 502 y queda en el log; nunca se le pasa su detalle a la persona. */
  private async call<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      this.logger.error(`Stripe: ${error instanceof Error ? error.message : String(error)}`);
      throw new BadGatewayException({ code: 'BILLING_UNAVAILABLE', message: 'Could not reach the billing service' });
    }
  }
}
