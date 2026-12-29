/**
 * - PENDING: entregado, sin respuesta
 * - EXPIRED: pasó su vigencia sin respuesta
 */
export type QuoteStatus = 'PENDING' | 'EXPIRED' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  PENDING:   'Sin respuesta',
  EXPIRED:   'Vencido',
  ACCEPTED:  'Aceptado',
  REJECTED:  'Rechazado',
  CANCELLED: 'Cancelado',
};

/** Vigencia que se propone, y la mayor que se acepta. */
export const QUOTE_VALID_DAYS     = 30;
export const QUOTE_MAX_VALID_DAYS = 365;
