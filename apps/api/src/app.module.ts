import { Module } from '@nestjs/common';
import { AccountModule } from './account/account.module';
import { AgendaModule } from './agenda/agenda.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { ArcoModule } from './arco/arco.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { BillingModule } from './billing/billing.module';
import { BranchesModule } from './branches/branches.module';
import { ClerkModule } from './clerk/clerk.module';
import { ServicesModule } from './services/services.module';
import { ClinicModule } from './clinic/clinic.module';
import { ConfigModule } from './config/config.module';
import { EncountersModule } from './encounters/encounters.module';
import { HealthModule } from './health/health.module';
import { MeModule } from './me/me.module';
import { PatientsModule } from './patients/patients.module';
import { QuotesModule } from './quotes/quotes.module';
import { RateLimitModule } from './rate-limit/rate-limit.module';
import { RemindersModule } from './reminders/reminders.module';
import { ReportsModule } from './reports/reports.module';
import { StorageModule } from './storage/storage.module';
import { SubscriptionModule } from './subscription/subscription.module';
import { TenancyModule } from './tenancy/tenancy.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [ConfigModule, ClerkModule, RateLimitModule, StorageModule, TenancyModule, AuthModule, AuditModule, HealthModule, MeModule, PatientsModule, ClinicModule, BranchesModule, ServicesModule, AgendaModule, AppointmentsModule, EncountersModule, BillingModule, QuotesModule, ReportsModule, ArcoModule, UsersModule, AccountModule, SubscriptionModule, RemindersModule],
})
export class AppModule {}
