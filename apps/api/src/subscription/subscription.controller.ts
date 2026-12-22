import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CLINIC_SETTINGS_ROLES } from '@medicalos/types';
import { choosePlanSchema, type ChoosePlanInput } from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { AllowedInReadOnly } from '../auth/read-only.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SubscriptionService } from './subscription.service';

/** Plan de la clínica. Lo que cobra ocurre en las páginas de Stripe: aquí nunca se ve una tarjeta. */
@Controller('subscription')
@Roles(...CLINIC_SETTINGS_ROLES)
export class SubscriptionController {
  constructor(private readonly subscriptions: SubscriptionService) {}

  @Get()
  current(@CurrentContext() { tenant }: RequestContext) {
    return this.subscriptions.current(tenant);
  }

  /** Dirección de Stripe para contratar el plan o confirmar el cambio. */
  @Post('checkout')
  @AllowedInReadOnly()
  @HttpCode(200)
  @Audit({ action: 'subscription.checkout', entityType: 'Tenant', entityId: 'response.id' })
  choosePlan(
    @CurrentContext() { db, tenant, user }: RequestContext,
    @Body(new ZodValidationPipe(choosePlanSchema)) input: ChoosePlanInput,
  ) {
    return this.subscriptions.choosePlan(db, tenant, user, input);
  }

  /** Dirección del portal de Stripe: forma de pago, facturas y cancelar. */
  @Post('portal')
  @AllowedInReadOnly()
  @HttpCode(200)
  @Audit({ action: 'subscription.portal', entityType: 'Tenant', entityId: 'response.id' })
  portal(@CurrentContext() { tenant }: RequestContext) {
    return this.subscriptions.portal(tenant);
  }
}
