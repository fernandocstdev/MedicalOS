import type { FactoryProvider } from '@nestjs/common';
import Stripe from 'stripe';
import { API_CONFIG, type ApiConfig } from '../config/api-config';

export const STRIPE = Symbol('STRIPE');

/** `null` sin llaves de Stripe: los planes se activan a mano. */
export type StripeClient = Stripe | null;

export const stripeProvider: FactoryProvider<StripeClient> = {
  provide:    STRIPE,
  inject:     [API_CONFIG],
  useFactory: ({ stripe }: ApiConfig) => (stripe ? new Stripe(stripe.secretKey, { maxNetworkRetries: 2, timeout: 15_000 }) : null),
};
