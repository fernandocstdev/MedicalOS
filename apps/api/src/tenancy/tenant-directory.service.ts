import { Injectable } from '@nestjs/common';
import { publicPrisma, type Tenant } from '@medicalos/db';

const CACHE_TTL_MS = 30_000;
/** Tope de entradas: también se guardan los slugs inexistentes, que cualquiera puede inventar */
const CACHE_MAX_ENTRIES = 1_000;

interface CacheEntry {
  tenant:    Tenant | null;
  expiresAt: number;
}

/** Busca tenants en `public.tenants` con caché corta para no consultar en cada request. */
@Injectable()
export class TenantDirectoryService {
  private readonly cache = new Map<string, CacheEntry>();

  async findBySlug(slug: string): Promise<Tenant | null> {
    const now    = Date.now();
    const cached = this.cache.get(slug);
    if (cached && cached.expiresAt > now) return cached.tenant;

    const tenant = await publicPrisma.tenant.findUnique({ where: { slug } });
    this.cache.delete(slug);
    if (this.cache.size >= CACHE_MAX_ENTRIES) {
      // Map conserva el orden de inserción: se descarta la entrada más antigua
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(slug, { tenant, expiresAt: now + CACHE_TTL_MS });
    return tenant;
  }

  /** Descarta la caché de una clínica tras modificarla en esta instancia. */
  invalidate(slug: string): void {
    this.cache.delete(slug);
  }
}
