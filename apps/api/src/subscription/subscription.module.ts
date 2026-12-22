import { Module } from '@nestjs/common';
import { stripeProvider } from './stripe.provider';
import { StripeWebhookController } from './stripe-webhook.controller';
import { SubscriptionController } from './subscription.controller';
import { SubscriptionService } from './subscription.service';

@Module({ controllers: [SubscriptionController, StripeWebhookController], providers: [stripeProvider, SubscriptionService] })
export class SubscriptionModule {}
