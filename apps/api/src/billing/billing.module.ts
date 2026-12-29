import { Module } from '@nestjs/common';
import { CashController } from './cash.controller';
import { CashService } from './cash.service';
import { ChargesController } from './charges.controller';
import { ChargesService } from './charges.service';
import { PatientPaymentsController, PatientPaymentsService } from './patient-payments';

@Module({
  controllers: [ChargesController, CashController, PatientPaymentsController],
  providers:   [ChargesService, CashService, PatientPaymentsService],
  exports:     [ChargesService],
})
export class BillingModule {}
