import { ConflictException } from '@nestjs/common';
import { Prisma } from '@medicalos/db';

/** Los cálculos van en centavos enteros; la base guarda pesos con 2 decimales. */
export const cents = (value: Prisma.Decimal | number | null | undefined) => Math.round(Number(value ?? 0) * 100);
export const decimal = (value: number) => new Prisma.Decimal((value / 100).toFixed(2));
/** Centavos → `"600.00"` */
export const pesos = (value: number) => (value / 100).toFixed(2);

/**
 * - ALREADY_CHARGED: la cita o el presupuesto ya tiene un cobro (`chargeId`)
 * - QUOTE_NOT_ACCEPTED: el presupuesto no está aceptado o se canceló
 * - BRANCH_REQUIRED: hay varias sucursales y no se eligió
 * - SERVICE_UNAVAILABLE: el servicio ya no está activo
 * - DISCOUNT_TOO_HIGH: el descuento supera el total, o lo que falta por pagar
 * - AMOUNT_TOO_HIGH: el monto supera lo que se debe, lo que queda por reembolsar o el efectivo
 * - CHARGE_CANCELLED / HAS_PAYMENTS: el cobro está cancelado / tiene pagos sin reembolsar
 * - CASH_CLOSED: no hay caja abierta en la sucursal / CASH_OPEN: ya hay una
 */
export type BillingErrorCode =
  | 'ALREADY_CHARGED' | 'QUOTE_NOT_ACCEPTED' | 'BRANCH_REQUIRED' | 'SERVICE_UNAVAILABLE' | 'DISCOUNT_TOO_HIGH' | 'AMOUNT_TOO_HIGH'
  | 'CHARGE_CANCELLED' | 'HAS_PAYMENTS' | 'CASH_CLOSED' | 'CASH_OPEN';

export const conflict = (code: BillingErrorCode, extra: object = {}) => new ConflictException({ code, message: code, ...extra });
