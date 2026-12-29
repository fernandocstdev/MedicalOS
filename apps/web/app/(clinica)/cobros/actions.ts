'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  cancelChargeSchema, cashMovementSchema, closeCashSchema, createChargeSchema, createPaymentSchema, createRefundSchema, openCashSchema, updateDiscountSchema, type z,
} from '@medicalos/validations';
import type { ActionResult } from '@/components/action-form';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';
import type { CashSessionDetail, Charge } from '@/lib/billing';

const MESSAGES: Record<string, string> = {
  BRANCH_REQUIRED:     'Elige la sucursal.',
  QUOTE_NOT_ACCEPTED:  'El presupuesto ya no está aceptado. Recarga la página.',
  SERVICE_UNAVAILABLE: 'Uno de los servicios ya no está activo. Recarga la página.',
  DISCOUNT_TOO_HIGH:   'El descuento no puede superar lo que falta por pagar.',
  AMOUNT_TOO_HIGH:     'El monto es mayor que lo disponible: lo que se debe, lo que queda por reembolsar o el efectivo en caja.',
  CHARGE_CANCELLED:    'El cobro está cancelado.',
  HAS_PAYMENTS:        'El cobro tiene pagos: reembólsalos antes de cancelarlo.',
  CASH_CLOSED:         'No hay una caja abierta en esta sucursal. Ábrela en la pestaña Caja.',
  CASH_OPEN:           'La caja de esta sucursal ya está abierta. Recarga la página.',
};

const codeOf = (error: unknown) => (error instanceof ApiError ? (error.body as { code?: string } | undefined)?.code : undefined);

function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) throw error;
  const blocked = blockedMessage(error);
  if (blocked) return blocked;
  const code = codeOf(error);
  if (code && MESSAGES[code]) return MESSAGES[code];
  if (error.status === 403) return 'Tu rol no puede hacer esto.';
  if (error.status === 404) return 'Ya no existe. Recarga la página.';
  if (error.status === 400) return 'Revisa los datos.';
  throw error;
}

function invalid(error: z.ZodError): ActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const { path, message } of error.issues) fieldErrors[path.join('.') || '_'] ??= message;
  return { fieldErrors, error: fieldErrors._ ?? fieldErrors.items };
}

/** Cada cobro se ve también en la cita, la ficha, el presupuesto y la caja. */
function refresh() {
  revalidatePath('/cobros', 'layout');
  revalidatePath('/agenda', 'layout');
  revalidatePath('/pacientes', 'layout');
  revalidatePath('/presupuestos/[id]', 'page');
}

async function send(method: 'POST' | 'PATCH', path: string, schema: z.ZodType, values: unknown): Promise<ActionResult> {
  const parsed = schema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  try {
    await apiSend(method, path, parsed.data);
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { ok: true };
}

const chargePath = (id: string) => `/charges/${encodeURIComponent(id)}`;
const cashPath   = (id: string) => `/cash-sessions/${encodeURIComponent(id)}`;
type Values = Record<string, string>;

export interface ChargeDraft {
  appointmentId?: string;
  patientId?:     string;
  branchId?:      string;
  items:          ({ serviceId: string; quantity: string } | { description: string; unitPrice: string; quantity: string })[];
  discount:       string;
  discountReason: string;
}

/** Registra el cobro y va a él. Si la cita o el presupuesto ya tenía uno, va a ese. */
async function openCharge(path: string, body: object): Promise<ActionResult> {
  let id: string | undefined;
  try {
    ({ id } = await apiSend<Charge>('POST', path, body));
  } catch (error) {
    if (codeOf(error) === 'ALREADY_CHARGED') id = ((error as ApiError).body as { chargeId?: string }).chargeId;
    if (!id) return { error: errorMessage(error) };
  }
  refresh();
  redirect(`/cobros/${id}`);
}

export async function createCharge(draft: ChargeDraft): Promise<ActionResult> {
  const parsed = createChargeSchema.safeParse({ ...draft, discount: draft.discount.trim() || 0 });
  return parsed.success ? openCharge('/charges', parsed.data) : invalid(parsed.error);
}

/** Cobra un presupuesto aceptado. */
export const chargeQuote = async (quoteId: string) => openCharge(`/quotes/${encodeURIComponent(quoteId)}/charge`, {});

export const payCharge      = async (id: string, values: Values) => send('POST', `${chargePath(id)}/payments`, createPaymentSchema, values);
export const refundCharge   = async (id: string, values: Values) => send('POST', `${chargePath(id)}/refunds`, createRefundSchema, values);
export const updateDiscount = async (id: string, values: Values) => send('PATCH', `${chargePath(id)}/discount`, updateDiscountSchema, values);
export const cancelCharge   = async (id: string, values: Values) => send('POST', `${chargePath(id)}/cancellation`, cancelChargeSchema, values);
export const addMovement    = async (id: string, values: Values) => send('POST', `${cashPath(id)}/movements`, cashMovementSchema, values);
export const closeCash      = async (id: string, values: Values) => send('POST', `${cashPath(id)}/closing`, closeCashSchema, values);

export async function openCash(branchId: string, values: Values): Promise<ActionResult> {
  const parsed = openCashSchema.safeParse({ ...values, branchId });
  if (!parsed.success) return invalid(parsed.error);
  let session: CashSessionDetail;
  try {
    session = await apiSend<CashSessionDetail>('POST', '/cash-sessions', parsed.data);
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  redirect(`/cobros/caja/${session.id}`);
}
