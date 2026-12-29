'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cancelQuoteSchema, createQuoteSchema } from '@medicalos/validations';
import type { ActionResult } from '@/components/action-form';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';
import type { Quote } from '@/lib/quotes';

const MESSAGES: Record<string, string> = {
  NOT_DENTAL:          'Solo un dentista de la clínica puede hacer presupuestos.',
  PROVIDER_REQUIRED:   'Elige el dentista.',
  BRANCH_REQUIRED:     'Elige la sucursal cuyo domicilio se imprime.',
  SERVICE_UNAVAILABLE: 'Uno de los servicios ya no está activo. Recarga la página.',
  ENTRY_NOT_PLANNED:   'El odontograma cambió y uno de los tratamientos ya no está por hacer. Recarga la página.',
  INVALID_VALIDITY:    'La vigencia debe ser de hoy en adelante y de un año como máximo.',
  DISCOUNT_FORBIDDEN:  'Solo el administrador puede dar descuento.',
  DISCOUNT_TOO_HIGH:   'El descuento no puede superar el total.',
  AMOUNT_TOO_HIGH:     'El total es demasiado alto.',
  QUOTE_EXPIRED:       'El presupuesto ya venció. Haz uno nuevo.',
  QUOTE_CANCELLED:     'El presupuesto está cancelado. Recarga la página.',
  QUOTE_CHARGED:       'El presupuesto ya se está cobrando. Primero hay que cancelar el cobro.',
  NOT_YOUR_QUOTE:      'Solo lo cancela el dentista que lo hizo o el administrador.',
};

function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) throw error;
  const blocked = blockedMessage(error);
  if (blocked) return blocked;
  const code = (error.body as { code?: string } | undefined)?.code;
  if (code && MESSAGES[code]) return MESSAGES[code];
  if (error.status === 403) return 'Tu rol no puede hacer esto.';
  if (error.status === 404) return 'Ya no existe. Recarga la página.';
  if (error.status === 400) return 'Revisa los datos.';
  throw error;
}

function refresh(quote: Quote) {
  revalidatePath(`/pacientes/${quote.patientId}`);
  revalidatePath(`/presupuestos/${quote.id}`);
}

export interface QuoteDraft {
  providerId?:    string;
  branchId?:      string;
  items:          { serviceId?: string; description?: string; entryIds: string[]; unitPrice: string; quantity: string }[];
  discount:       string;
  discountReason: string;
  validUntil:     string;
  notes:          string;
}

/** Guarda el presupuesto y va a su versión para imprimir. */
export async function createQuote(patientId: string, draft: QuoteDraft): Promise<ActionResult> {
  const parsed = createQuoteSchema.safeParse({ ...draft, discount: draft.discount.trim() || 0 });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const { path, message } of parsed.error.issues) fieldErrors[path.join('.') || '_'] ??= message;
    return { fieldErrors, error: fieldErrors._ ?? fieldErrors.items ?? 'Revisa los campos marcados.' };
  }
  let quote: Quote;
  try {
    quote = await apiSend<Quote>('POST', `/patients/${encodeURIComponent(patientId)}/quotes`, parsed.data);
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh(quote);
  redirect(`/presupuestos/${quote.id}`);
}

const send = async (id: string, path: string, body: object): Promise<string | null> => {
  try {
    refresh(await apiSend<Quote>('POST', `/quotes/${encodeURIComponent(id)}/${path}`, body));
  } catch (error) {
    return errorMessage(error);
  }
  return null;
};

/** Registra lo que respondió el paciente. Devuelve un mensaje si falla. */
export const respondQuote = async (id: string, accepted: boolean) => send(id, accepted ? 'acceptance' : 'rejection', {});

/** Devuelve un mensaje si falla. */
export async function cancelQuote(id: string, reason: string): Promise<string | null> {
  const parsed = cancelQuoteSchema.safeParse({ reason });
  return parsed.success ? send(id, 'cancellation', parsed.data) : parsed.error.issues[0].message;
}
