import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { BILLING_READ_ROLES, BILLING_WRITE_ROLES } from '@medicalos/types';
import { cashMovementSchema, closeCashSchema, openCashSchema, type CashMovementInput, type CloseCashInput, type OpenCashInput } from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { AllowedInReadOnly } from '../auth/read-only.decorator';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { CashService } from './cash.service';

const uuid = new ParseUUIDPipe({ version: '4' });

@Controller('cash-sessions')
@Roles(...BILLING_READ_ROLES)
export class CashController {
  constructor(private readonly cash: CashService) {}

  @Get()
  overview(@CurrentContext() { db }: RequestContext) {
    return this.cash.overview(db);
  }

  @Get(':id')
  @Audit({ action: 'cash.read', entityType: 'CashSession' })
  get(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.cash.get(db, id);
  }

  @Post()
  @Roles(...BILLING_WRITE_ROLES)
  @Audit({ action: 'cash.open', entityType: 'CashSession', entityId: 'response.id' })
  open(@CurrentContext() { db, user }: RequestContext, @Body(new ZodValidationPipe(openCashSchema)) input: OpenCashInput) {
    return this.cash.open(db, user.id, input);
  }

  @Post(':id/movements')
  @Roles(...BILLING_WRITE_ROLES)
  @Audit({ action: 'cash.movement', entityType: 'CashSession' })
  addMovement(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(cashMovementSchema)) input: CashMovementInput) {
    return this.cash.addMovement(db, user.id, id, input);
  }

  @Post(':id/closing')
  @AllowedInReadOnly()
  @Roles(...BILLING_WRITE_ROLES)
  @Audit({ action: 'cash.close', entityType: 'CashSession' })
  close(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(closeCashSchema)) input: CloseCashInput) {
    return this.cash.close(db, user.id, id, input);
  }
}
