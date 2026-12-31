import type { ChargeStatus, PaymentMethodName } from '@medicalos/types';

type PersonName = { firstName: string; lastName: string };

/** Máximo de cobros que regresa `GET /charges`. */
export const CHARGES_LIMIT = 200;

/** Cada elemento de `GET /charges`. Montos en pesos, como texto (`"600.00"`). */
export interface ChargeSummary {
  id:            string;
  folio:         number;
  createdAt:     string;
  patient:       PersonName & { id: string };
  appointmentId: string | null;
  concept:       string;
  total:         string;
  paid:          string;
  balance:       string;
  status:        ChargeStatus;
}

export interface Payment {
  id:         string;
  folio:      number;
  refundOfId: string | null;
  amount:     string;
  refundable: string;
  method:     PaymentMethodName;
  notes:      string | null;
  createdAt:  string;
  createdBy:  PersonName;
}

/** `GET /charges/:id` */
export interface Charge extends ChargeSummary {
  branch:         { id: string; name: string; address: string | null; phone: string | null };
  items:          { description: string; quantity: number; unitPrice: string; amount: string }[];
  /** Presupuesto del que salió */
  quote:          { id: string; folio: number } | null;
  subtotal:       string;
  discount:       string;
  discountReason: string | null;
  payments:       Payment[];
  createdBy:      PersonName;
  cancelledAt:    string | null;
  cancelledBy:    PersonName | null;
  cancelReason:   string | null;
}

/** `GET /patients/:id/payments` */
export interface PatientPayments {
  totals:   { billed: string; paid: string; balance: string };
  payments: (Omit<Payment, 'refundable'> & { charge: { id: string; folio: number; concept: string } })[];
}

export interface CashSession {
  id:             string;
  branch:         { id: string; name: string };
  openedAt:       string;
  openedBy:       PersonName;
  openingAmount:  string;
  closedAt:       string | null;
  closedBy:       PersonName | null;
  expectedAmount: string | null;
  countedAmount:  string | null;
  difference:     string | null;
  closingNotes:   string | null;
}

export interface CashEntry {
  at:      string;
  kind:    'PAYMENT' | 'REFUND' | 'IN' | 'OUT';
  method:  PaymentMethodName;
  amount:  string;
  concept: string;
  charge:  { id: string; folio: number } | null;
  by:      PersonName;
}

/** `GET /cash-sessions/:id` */
export interface CashSessionDetail extends CashSession {
  byMethod:     Record<PaymentMethodName, string>;
  movementsIn:  string;
  movementsOut: string;
  cash:         string;
  entries:      CashEntry[];
}

/** `GET /cash-sessions` */
export interface CashOverview {
  branches: { id: string; name: string; session: CashSession | null }[];
  history:  CashSession[];
}

export const CASH_ENTRY_LABELS: Record<CashEntry['kind'], string> = { PAYMENT: 'Cobro', REFUND: 'Reembolso', IN: 'Entrada', OUT: 'Salida' };

/** `"$1,250.50"` → 1250.5; 0 si no es un número. */
export const parseMoney = (text: string) => Number(text.replace(/[$,\s]/g, '')) || 0;

/** `"-15.00"` → `Faltan $15.00` */
export function differenceText(difference: string, format: (value: number) => string): string {
  const value = Number(difference);
  if (value === 0) return 'Sin diferencia';
  return value < 0 ? `Faltan ${format(-value)}` : `Sobran ${format(value)}`;
}
