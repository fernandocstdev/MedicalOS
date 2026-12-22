import { Controller, Headers, HttpCode, Post, Req, type RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { Public } from '../auth/public.decorator';
import { SkipRateLimit } from '../rate-limit/skip-rate-limit.decorator';
import { SubscriptionService } from './subscription.service';

/** Avisos de Stripe. Sin sesión ni clínica: la firma prueba que vienen de Stripe. */
@Controller('webhooks/stripe')
export class StripeWebhookController {
  constructor(private readonly subscriptions: SubscriptionService) {}

  @Post()
  @Public()
  @SkipRateLimit()
  @HttpCode(204)
  receive(@Req() request: RawBodyRequest<Request>, @Headers('stripe-signature') signature: string | undefined): Promise<void> {
    return this.subscriptions.handleWebhook(request.rawBody, signature);
  }
}
