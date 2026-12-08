import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { TenantClientRegistry, type PrismaClient } from '@medicalos/db';
import { API_CONFIG, type ApiConfig } from '../config/api-config';

/** Entrega el PrismaClient del schema de un tenant. */
@Injectable()
export class TenantPrismaService implements OnModuleDestroy {
  private readonly logger = new Logger(TenantPrismaService.name);
  private readonly registry: TenantClientRegistry;

  constructor(@Inject(API_CONFIG) config: ApiConfig) {
    this.registry = new TenantClientRegistry({
      baseUrl:         config.tenantDatabaseUrl,
      maxClients:      config.tenantDbMaxClients,
      connectionLimit: config.tenantDbConnectionLimit,
    });
    const { maxClients, connectionLimit, maxConnections } = this.registry.limits;
    this.logger.log(
      `Pools de clínicas: hasta ${maxClients} clientes × ${connectionLimit} conexiones = ${maxConnections} conexiones`,
    );
  }

  forSchema(schemaName: string): PrismaClient {
    return this.registry.get(schemaName);
  }

  async onModuleDestroy(): Promise<void> {
    await this.registry.disconnectAll();
  }
}
