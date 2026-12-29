import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { BILLING_WRITE_ROLES, QUOTE_ROLES, QUOTE_WRITE_ROLES } from '@medicalos/types';
import { cancelQuoteSchema, createQuoteSchema, type CancelQuoteInput, type CreateQuoteInput } from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ChargesService } from '../billing/charges.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { QuotesService } from './quotes.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Presupuestos. Los hacen el dentista y el administrador; Recepción los ve y registra la respuesta. */
@Controller()
@Roles(...QUOTE_ROLES)
export class QuotesController {
  constructor(private readonly quotes: QuotesService, private readonly charges: ChargesService) {}

  @Get('patients/:id/quotes')
  @Audit({ action: 'patient.quotes.read', entityType: 'Patient' })
  list(@CurrentContext() { db, tenant, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.quotes.listByPatient(db, tenant.timezone, user, id);
  }

  /** Dentistas y tratamientos por hacer, para armar uno */
  @Get('patients/:id/quote-options')
  @Roles(...QUOTE_WRITE_ROLES)
  @Audit({ action: 'patient.dental.read', entityType: 'Patient' })
  options(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.quotes.options(db, user, id);
  }

  @Post('patients/:id/quotes')
  @Roles(...QUOTE_WRITE_ROLES)
  @Audit({ action: 'quote.create', entityType: 'Quote', entityId: 'response.id' })
  create(@CurrentContext() { db, tenant, user }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(createQuoteSchema)) input: CreateQuoteInput) {
    return this.quotes.create(db, tenant, user, id, input);
  }

  /** Aceptados sin cobrar. Va antes de `quotes/:id` */
  @Get('quotes/to-charge')
  @Roles(...BILLING_WRITE_ROLES)
  toCharge(@CurrentContext() { db, tenant, user }: RequestContext) {
    return this.quotes.listToCharge(db, tenant.timezone, user);
  }

  @Get('quotes/:id')
  @Audit({ action: 'quote.read', entityType: 'Quote' })
  get(@CurrentContext() { db, tenant, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.quotes.get(db, tenant.timezone, user, id);
  }

  @Post('quotes/:id/acceptance')
  @Audit({ action: 'quote.accept', entityType: 'Quote' })
  accept(@CurrentContext() { db, tenant, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.quotes.respond(db, tenant.timezone, user, id, 'ACCEPTED');
  }

  @Post('quotes/:id/rejection')
  @Audit({ action: 'quote.reject', entityType: 'Quote' })
  reject(@CurrentContext() { db, tenant, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.quotes.respond(db, tenant.timezone, user, id, 'REJECTED');
  }

  @Post('quotes/:id/charge')
  @Roles(...BILLING_WRITE_ROLES)
  @Audit({ action: 'charge.create', entityType: 'Charge', entityId: 'response.id' })
  charge(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.charges.createFromQuote(db, user.id, id);
  }

  @Post('quotes/:id/cancellation')
  @Roles(...QUOTE_WRITE_ROLES)
  @Audit({ action: 'quote.cancel', entityType: 'Quote' })
  cancel(@CurrentContext() { db, tenant, user }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(cancelQuoteSchema)) input: CancelQuoteInput) {
    return this.quotes.cancel(db, tenant.timezone, user, id, input);
  }
}
