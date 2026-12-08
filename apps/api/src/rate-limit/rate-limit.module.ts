import { Global, Module } from '@nestjs/common';
import { RateLimitGuard } from './rate-limit.guard';
import { RateLimitService, rateLimitStoreProvider } from './rate-limit.service';

/** El guard se registra en AuthModule para fijar su orden: después del AuthGuard. */
@Global()
@Module({
  providers: [rateLimitStoreProvider, RateLimitService, RateLimitGuard],
  exports:   [RateLimitService, RateLimitGuard],
})
export class RateLimitModule {}
