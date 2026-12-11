import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { BILLING_ADMIN_ROLES, BILLING_READ_ROLES, BILLING_WRITE_ROLES } from '@medicalos/types';
import {
  cancelChargeSchema, createChargeSchema, createPaymentSchema, createRefundSchema, listChargesQuerySchema, updateDiscountSchema,
  type CancelChargeInput, type CreateChargeInput, type CreatePaymentInput, type CreateRefundInput, type ListChargesQuery, type UpdateDiscountInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ChargesService } from './charges.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Cobros. Los ven administración, recepción y contabilidad; corregirlos, solo el administrador. */
@Controller('charges')
@Roles(...BILLING_READ_ROLES)
export class ChargesController {
  constructor(private readonly charges: ChargesService) {}

  @Get()
  list(@CurrentContext() { db }: RequestContext, @Query(new ZodValidationPipe(listChargesQuerySchema)) query: ListChargesQuery) {
    return this.charges.list(db, query);
  }

  @Get(':id')
  @Audit({ action: 'charge.read', entityType: 'Charge' })
  get(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.charges.get(db, id);
  }

  @Post()
  @Roles(...BILLING_WRITE_ROLES)
  @Audit({ action: 'charge.create', entityType: 'Charge', entityId: 'response.id' })
  create(@CurrentContext() { db, user }: RequestContext, @Body(new ZodValidationPipe(createChargeSchema)) input: CreateChargeInput) {
    return this.charges.create(db, user.id, input);
  }

  @Post(':id/payments')
  @Roles(...BILLING_WRITE_ROLES)
  @Audit({ action: 'charge.pay', entityType: 'Charge' })
  pay(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(createPaymentSchema)) input: CreatePaymentInput) {
    return this.charges.pay(db, user.id, id, input);
  }

  @Post(':id/refunds')
  @Roles(...BILLING_ADMIN_ROLES)
  @Audit({ action: 'charge.refund', entityType: 'Charge' })
  refund(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(createRefundSchema)) input: CreateRefundInput) {
    return this.charges.refund(db, user.id, id, input);
  }

  @Patch(':id/discount')
  @Roles(...BILLING_ADMIN_ROLES)
  @Audit({ action: 'charge.discount', entityType: 'Charge' })
  updateDiscount(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(updateDiscountSchema)) input: UpdateDiscountInput) {
    return this.charges.updateDiscount(db, id, input);
  }

  @Post(':id/cancellation')
  @Roles(...BILLING_ADMIN_ROLES)
  @Audit({ action: 'charge.cancel', entityType: 'Charge' })
  cancel(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(cancelChargeSchema)) input: CancelChargeInput) {
    return this.charges.cancel(db, user.id, id, input);
  }
}
