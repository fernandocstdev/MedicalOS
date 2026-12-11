export type PaymentMethodName = 'CASH' | 'TRANSFER' | 'CARD';
export const PAYMENT_METHODS = ['CASH', 'CARD', 'TRANSFER'] as const satisfies readonly PaymentMethodName[];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodName, string> = {
  CASH:     'Efectivo',
  CARD:     'Tarjeta',
  TRANSFER: 'Transferencia',
};

export type ChargeStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELLED';

export const CHARGE_STATUS_LABELS: Record<ChargeStatus, string> = {
  PENDING:   'Por cobrar',
  PARTIAL:   'Pago parcial',
  PAID:      'Pagado',
  CANCELLED: 'Cancelado',
};
