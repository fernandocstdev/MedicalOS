import { Injectable, Logger } from '@nestjs/common';
import { publicPrisma } from '@medicalos/db';

const TIMEOUT_MS = 2_000;
/** El endpoint es público y sin límite de uso: a lo más una consulta a la base en este lapso */
const CACHE_MS = 2_000;

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  private last?: { at: number; result: Promise<boolean> };

  isDatabaseUp(): Promise<boolean> {
    const now = Date.now();
    if (!this.last || now - this.last.at >= CACHE_MS) this.last = { at: now, result: this.probe() };
    return this.last.result;
  }

  private async probe(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        publicPrisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS); }),
      ]);
      return true;
    } catch (error) {
      this.logger.error(`La base de datos no responde: ${error instanceof Error ? error.message.trim().split('\n').pop() : 'error'}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}
