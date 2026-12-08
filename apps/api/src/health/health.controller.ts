import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/public.decorator';
import { SkipRateLimit } from '../rate-limit/skip-rate-limit.decorator';

@Public()
@SkipRateLimit()
@Controller('health')
export class HealthController {
  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
