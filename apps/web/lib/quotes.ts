import type { ChargeStatus, DentalCondition, QuoteStatus } from '@medicalos/types';
import type { ClinicalDocument } from './documents';

type PersonName = { firstName: string; lastName: string };

/** Cada elemento de `GET /patients/:id/quotes`. Montos en pesos, como texto (`"600.00"`). */
export interface QuoteSummary {
  id:         string;
  folio:      number;
  patientId:  string;
  createdAt:  string;
  /** Último día para aceptarlo, `AAAA-MM-DD` */
  validUntil: string;
  provider:   PersonName;
  concept:    string;
  total:      string;
  status:     QuoteStatus;
  /** Su cobro vigente; `null` también si el rol no ve cobros */
  charge:     { id: string; status: ChargeStatus; paid: string; balance: string } | null;
}

/** Cada elemento de `GET /quotes/to-charge` */
export interface QuoteToCharge extends QuoteSummary { patient: PersonName & { id: string } }

/** `GET /quotes/:id` */
export interface Quote extends QuoteSummary {
  letterhead:     ClinicalDocument['letterhead'];
  /** `detail`: tratamiento y piezas */
  items:          { description: string; detail: string | null; quantity: number; unitPrice: string; amount: string }[];
  subtotal:       string;
  discount:       string;
  discountReason: string | null;
  notes:          string | null;
  createdBy:      PersonName;
  respondedAt:    string | null;
  respondedBy:    PersonName | null;
  cancelledAt:    string | null;
  cancelledBy:    PersonName | null;
  cancelReason:   string | null;
  /** Ya tiene cobro */
  charged:        boolean;
  canRespond:     boolean;
  canCancel:      boolean;
}

/** `GET /patients/:id/quote-options` */
export interface QuoteOptions {
  providers: (PersonName & { id: string })[];
  planned:   { entryIds: string[]; condition: DentalCondition; text: string; /** Folio del presupuesto que ya lo incluye */ quotedIn: number | null }[];
}
