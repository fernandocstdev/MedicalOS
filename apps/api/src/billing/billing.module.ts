import { Module } from '@nestjs/common';
import { CashController } from './cash.controller';
import { CashService } from './cash.service';
import { ChargesController } from './charges.controller';
import { ChargesService } from './charges.service';

@Module({ controllers: [ChargesController, CashController], providers: [ChargesService, CashService] })
export class BillingModule {}
