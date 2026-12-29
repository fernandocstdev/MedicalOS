import { z } from 'zod';
import { optionalText } from './patient';

const MAX_AMOUNT = 9_999_999.99;

/** Monto en pesos con hasta 2 decimales; acepta `"$1,250.50"`. */
export const money = (min: 0 | 0.01) => z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value;
    const clean = value.replace(/[$,\s]/g, '');
    return clean === '' ? undefined : Number(clean);
  },
  z.number({ error: (issue) => (issue.input === undefined ? 'Escribe el monto' : 'Monto inválido') })
    .min(min, min === 0 ? 'No puede ser negativo' : 'Debe ser mayor que cero')
    .max(MAX_AMOUNT, 'Monto demasiado alto')
    .refine((value) => Number.isFinite(value) && Math.abs(Math.round(value * 100) - value * 100) < 1e-6, 'Usa hasta 2 decimales'),
);

const text = (max: number, message: string) => z.string().trim().min(1, message).max(max, `Máximo ${max} caracteres`);
const reason = text(300, 'Escribe el motivo');
export const paymentMethodSchema = z.enum(['CASH', 'CARD', 'TRANSFER'], { error: 'Elige la forma de pago' });
// `refine` y no `.int()`: este último corta la unión de abajo y el mensaje se perdería
const quantity = z.coerce.number({ error: 'Cantidad inválida' }).min(1, 'Mínimo 1').max(100, 'Máximo 100').refine(Number.isInteger, 'Número entero');

/** Del catálogo (nombre y precio los pone la API) o un concepto libre. */
export const chargeItemSchema = z.union([
  z.object({ serviceId: z.string().uuid(), quantity }).strict(),
  z.object({ description: text(200, 'Escribe el concepto'), unitPrice: money(0), quantity }).strict(),
]);

const discountFields = { discount: money(0), discountReason: optionalText(300) };
const needsReason = (value: { discount?: number; discountReason?: string | null }) => !value.discount || Boolean(value.discountReason);
const REASON_ISSUE = { message: 'Escribe el motivo del descuento', path: ['discountReason'] };

export const createChargeSchema = z.object({
  /** De una cita (paciente y sucursal salen de ella) o de un paciente */
  appointmentId: z.string().uuid().optional(),
  patientId:     z.string().uuid().optional(),
  branchId:      z.string().uuid().optional(),
  items:         z.array(chargeItemSchema).min(1, 'Agrega al menos un concepto').max(30, 'Máximo 30 conceptos'),
  ...discountFields,
  discount:      discountFields.discount.default(0),
}).strict()
  .refine((value) => Boolean(value.appointmentId) !== Boolean(value.patientId), 'Indica la cita o el paciente')
  .refine(needsReason, REASON_ISSUE);

export const updateDiscountSchema = z.object(discountFields).strict().refine(needsReason, REASON_ISSUE);

export const createPaymentSchema = z.object({ amount: money(0.01), method: paymentMethodSchema, notes: optionalText(300) }).strict();

export const createRefundSchema = z.object({
  paymentId: z.string().uuid('Elige el pago'), amount: money(0.01), method: paymentMethodSchema, reason,
}).strict();

export const cancelChargeSchema = z.object({ reason }).strict();

export const listChargesQuerySchema = z.object({
  status:        z.enum(['pending']).optional(),
  patientId:     z.string().uuid().optional(),
  appointmentId: z.string().uuid().optional(),
}).strict();

export const openCashSchema     = z.object({ branchId: z.string().uuid('Elige la sucursal'), openingAmount: money(0) }).strict();
export const cashMovementSchema = z.object({ kind: z.enum(['IN', 'OUT']), amount: money(0.01), concept: text(200, 'Escribe el concepto') }).strict();
export const closeCashSchema    = z.object({ countedAmount: money(0), notes: optionalText(300) }).strict();

export type CreateChargeInput   = z.infer<typeof createChargeSchema>;
export type UpdateDiscountInput = z.infer<typeof updateDiscountSchema>;
export type CreatePaymentInput  = z.infer<typeof createPaymentSchema>;
export type CreateRefundInput   = z.infer<typeof createRefundSchema>;
export type CancelChargeInput   = z.infer<typeof cancelChargeSchema>;
export type ListChargesQuery    = z.infer<typeof listChargesQuerySchema>;
export type OpenCashInput       = z.infer<typeof openCashSchema>;
export type CashMovementInput   = z.infer<typeof cashMovementSchema>;
export type CloseCashInput      = z.infer<typeof closeCashSchema>;
