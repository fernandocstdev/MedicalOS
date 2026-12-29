import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { QuotesController } from './quotes.controller';
import { QuotesService } from './quotes.service';

@Module({ imports: [BillingModule], controllers: [QuotesController], providers: [QuotesService] })
export class QuotesModule {}
