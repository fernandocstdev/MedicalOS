import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { ConfigModule } from './config/config.module';
import { HealthModule } from './health/health.module';
import { MeModule } from './me/me.module';
import { TenancyModule } from './tenancy/tenancy.module';

@Module({
  imports: [ConfigModule, TenancyModule, AuthModule, HealthModule, MeModule],
})
export class AppModule {}
