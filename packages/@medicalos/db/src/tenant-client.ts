import { PrismaClient } from '@prisma/client';

/** Nombres de schema válidos: evita inyección vía URL y colisiones con schemas del sistema. */
const TENANT_SCHEMA_PATTERN = /^tenant_[a-z0-9_]{1,56}$/;

const DEFAULT_MAX_CLIENTS = 50;
const DEFAULT_CONNECTION_LIMIT = 5;

export function isValidTenantSchemaName(schemaName: string): boolean {
  return TENANT_SCHEMA_PATTERN.test(schemaName);
}

/** Construye la URL de conexión apuntando al schema del tenant. */
export function buildTenantDatabaseUrl(
  baseUrl: string,
  schemaName: string,
  connectionLimit = DEFAULT_CONNECTION_LIMIT,
): string {
  if (!isValidTenantSchemaName(schemaName)) {
    throw new Error(`Invalid tenant schema name: "${schemaName}"`);
  }
  const url = new URL(baseUrl);
  url.searchParams.set('schema', schemaName);
  url.searchParams.set('connection_limit', String(connectionLimit));
  return url.toString();
}

export interface TenantClientRegistryOptions {
  baseUrl:          string;
  maxClients?:      number;
  connectionLimit?: number;
}

/**
 * Un PrismaClient por schema de tenant, con caché LRU acotada.
 * Se usa en lugar de `SET search_path` porque el pool de Prisma comparte conexiones
 * entre requests y el search_path podría filtrarse a otro tenant.
 */
export class TenantClientRegistry {
  private readonly clients = new Map<string, PrismaClient>();
  private readonly maxClients: number;
  private readonly connectionLimit: number;

  constructor(private readonly options: TenantClientRegistryOptions) {
    this.maxClients      = options.maxClients ?? DEFAULT_MAX_CLIENTS;
    this.connectionLimit = options.connectionLimit ?? DEFAULT_CONNECTION_LIMIT;
  }

  get(schemaName: string): PrismaClient {
    const cached = this.clients.get(schemaName);
    if (cached) {
      // Reinsertar para marcarlo como el más reciente (Map conserva orden de inserción)
      this.clients.delete(schemaName);
      this.clients.set(schemaName, cached);
      return cached;
    }

    const client = new PrismaClient({
      datasourceUrl: buildTenantDatabaseUrl(this.options.baseUrl, schemaName, this.connectionLimit),
    });
    this.clients.set(schemaName, client);
    this.evictOverflow();
    return client;
  }

  async disconnectAll(): Promise<void> {
    const clients = [...this.clients.values()];
    this.clients.clear();
    await Promise.all(clients.map((client) => client.$disconnect()));
  }

  private evictOverflow(): void {
    while (this.clients.size > this.maxClients) {
      const [oldestSchema, oldestClient] = this.clients.entries().next().value as [string, PrismaClient];
      this.clients.delete(oldestSchema);
      void oldestClient.$disconnect();
    }
  }
}
