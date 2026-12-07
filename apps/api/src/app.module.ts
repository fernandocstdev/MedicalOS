import { Module } from '@nestjs/common';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { ConfigModule } from './config/config.module';
import { HealthModule } from './health/health.module';
import { MeModule } from './me/me.module';
import { PatientsModule } from './patients/patients.module';
import { TenancyModule } from './tenancy/tenancy.module';

@Module({
  imports: [ConfigModule, TenancyModule, AuthModule, AuditModule, HealthModule, MeModule, PatientsModule],
})
export class AppModule {}
