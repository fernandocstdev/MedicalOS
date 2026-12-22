import type { BillingInterval, PlanType } from '@medicalos/types';

/**
 * Cómo se reconoce en Stripe lo que crea `pnpm stripe:setup`, sin guardar sus ids en variables de entorno: los
 * precios vigentes por `lookup_key` y las dos configuraciones del portal de clientes por `metadata`.
 */
export const priceLookupKey = (plan: `${PlanType}`, interval: BillingInterval) => `medicalos_${plan.toLowerCase()}_${interval}`;

export const PORTAL_KEY = 'medicalos_portal';
/** `manage`: forma de pago, facturas y cancelar. `change`: solo confirmar el plan que ya validó la API. */
export type PortalKind = 'manage' | 'change';
