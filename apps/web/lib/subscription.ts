import type { BillingInterval, PlanType } from '@medicalos/types';

/** `GET /subscription` */
export interface Subscription {
  /** Hay cobro en línea; sin él, el plan se activa a mano */
  enabled: boolean;
  subscription: {
    plan:       `${PlanType}`;
    interval:   BillingInterval;
    /** Lo que paga cada periodo, que puede no ser el precio de hoy; `null` si tiene un descuento */
    price:      number | null;
    renewsAt:   string | null;
    endsAt:     string | null;
    /** Aún no se cobra: siguen corriendo los días de prueba */
    inTrial:    boolean;
    paymentDue: boolean;
  } | null;
}

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });

/** Precio de un plan, sin centavos: `$1,099` */
export const formatPrice = (amount: number) => pesos.format(amount);
