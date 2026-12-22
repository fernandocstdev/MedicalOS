import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../auth/public.decorator';
import { SkipRateLimit } from '../rate-limit/skip-rate-limit.decorator';
import { HealthService } from './health.service';

@Public()
@SkipRateLimit()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** 503 si la base no responde: el proveedor deja de enviarle tráfico a esta instancia. */
  @Get()
  async check(): Promise<{ status: 'ok' }> {
    if (!(await this.health.isDatabaseUp())) {
      throw new ServiceUnavailableException({ statusCode: 503, code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable' });
    }
    return { status: 'ok' };
  }
}
