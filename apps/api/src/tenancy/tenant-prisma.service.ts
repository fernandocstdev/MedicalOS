import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { TenantClientRegistry, type PrismaClient } from '@medicalos/db';
import { API_CONFIG, type ApiConfig } from '../config/api-config';

/** Entrega el PrismaClient del schema de un tenant. */
@Injectable()
export class TenantPrismaService implements OnModuleDestroy {
  private readonly logger = new Logger(TenantPrismaService.name);
  private readonly registry: TenantClientRegistry;
  private readonly background: TenantClientRegistry;

  constructor(@Inject(API_CONFIG) config: ApiConfig) {
    this.registry = new TenantClientRegistry({
      baseUrl:         config.tenantDatabaseUrl,
      maxClients:      config.tenantDbMaxClients,
      connectionLimit: config.tenantDbConnectionLimit,
    });
    this.background = new TenantClientRegistry({ baseUrl: config.tenantDatabaseUrl, maxClients: 1, connectionLimit: 1 });
    const { maxClients, connectionLimit, maxConnections } = this.registry.limits;
    this.logger.log(
      `Pools de clínicas: hasta ${maxClients} clientes × ${connectionLimit} conexiones = ${maxConnections} conexiones`,
    );
  }

  forSchema(schemaName: string): PrismaClient {
    return this.registry.get(schemaName);
  }

  /**
   * Para tareas que recorren las clínicas de una en una: una sola conexión, aparte de las de los requests, para no
   * sacar de la caché a las clínicas que están trabajando. El cliente anterior se cierra al pedir otra clínica.
   */
  forBackground(schemaName: string): PrismaClient {
    return this.background.get(schemaName);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.registry.disconnectAll(), this.background.disconnectAll()]);
  }
}
