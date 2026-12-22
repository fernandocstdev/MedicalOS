# Multi-tenancy

Cada clínica (tenant) tiene su propio **schema de PostgreSQL** dentro de una misma base de datos.
Por qué se eligió así: [ADR 0001](../adr/0001-schema-por-clinica.md).

```
medicalos (base de datos)
├── public                  → tenants (registro global de clínicas)
├── tenant_template         → schema contra el que se generan las migraciones del dominio
├── tenant_clinicaabc       → users, patients, appointments, payments, audit_logs…
└── tenant_otra             → mismas tablas, datos de otra clínica
```

## Los dos schemas de Prisma

| Archivo | Schema destino | Contenido | Variable |
|---|---|---|---|
| [`prisma/public/schema.prisma`](../../packages/@medicalos/db/prisma/public/schema.prisma) | `public` | Solo `tenants` | `DATABASE_URL` |
| [`prisma/tenant/schema.prisma`](../../packages/@medicalos/db/prisma/tenant/schema.prisma) | `tenant_<slug>` | Todo el dominio | `TENANT_DATABASE_URL` |

Las migraciones del dominio se generan contra `tenant_template`. Su SQL no está calificado por
schema, así que el mismo archivo se aplica a cada `tenant_<slug>` con `prisma migrate deploy`
apuntando `?schema=` a esa clínica. Cada clínica tiene su propia tabla `_prisma_migrations`.

## Slug, subdominio y nombre de schema

| Concepto | Ejemplo | Regla |
|---|---|---|
| Slug | `clinica-abc` | Label DNS: `^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$` y no reservado |
| Subdominio | `clinica-abc.medicalos.mx` | `<slug>.<TENANT_BASE_DOMAIN>` |
| Schema | `tenant_clinica_abc` | `tenant_` + slug con `-` → `_`; debe cumplir `^tenant_[a-z0-9_]{1,56}$` |

La validación del nombre de schema impide inyectar SQL o apuntar a schemas del sistema. Es la razón
por la que `provision-tenant` puede interpolarlo en `CREATE SCHEMA`.

**Slugs reservados.** Los subdominios técnicos (`api`, `www`, `app`, `admin`, `static`, `mail`, …)
están en `RESERVED_TENANT_SLUGS`
([`tenant-slug.ts`](../../packages/@medicalos/types/src/tenant-slug.ts)). `isAssignableTenantSlug`
(formato válido y no reservado) es la regla para dar de alta una clínica: `provision-tenant` rechaza
un slug reservado y `resolveTenantSlug` nunca lo resuelve como clínica. Un subdominio de
infraestructura nuevo se agrega a la lista antes de publicarlo.

## Resolución del tenant en cada request

[`resolveTenantSlug`](../../packages/@medicalos/types/src/tenant-slug.ts) vive en
`@medicalos/types` y la usan web y API:

1. Si viene el header `X-Tenant-Slug`, se usa ese valor.
2. Si no, se toma el subdominio inmediato bajo `TENANT_BASE_DOMAIN` (`a.b.medicalos.mx` no cuenta).
3. Si el resultado no es un slug válido o es reservado (p. ej. `api.medicalos.mx`), no hay tenant (404).

El web siempre manda el header, calculado con el subdominio con el que se abrió el portal. Prefiere
`x-forwarded-host` sobre `host` porque, tras un `redirect()` dentro de una Server Action, Next reescribe
`host` sin subdominio.

**El slug solo selecciona; no autoriza.** Falsificar el header no da acceso a otra clínica: el
`AuthGuard` exige que la organización activa del token de Clerk sea `tenants.clerk_organization_id`
y que el token se haya emitido en el subdominio de esa clínica (claim `azp`).
Ver [autenticación](autenticacion-y-permisos.md).

La búsqueda en `public.tenants` tiene una caché en memoria de 30 s
([`TenantDirectoryService`](../../apps/api/src/tenancy/tenant-directory.service.ts)). Consecuencia:
suspender una clínica tarda hasta 30 s en surtir efecto en cada instancia de la API.

Solo `SUSPENDED` bloquea el acceso (403); se pone a mano. `CANCELLED` (terminó la suscripción) entra en
[solo lectura](registro-de-clinicas.md#prueba-gratis), igual que `TRIALING` con la prueba vencida y
`ACTIVE` con un [pago por fuera](suscripcion-y-cobro.md#pagos-por-fuera) vencido. `ACTIVE` y `PAST_DUE`
(pago pendiente) trabajan normal. Quién los cambia: [suscripción y cobro](suscripcion-y-cobro.md).

## Un PrismaClient por schema

[`TenantClientRegistry`](../../packages/@medicalos/db/src/tenant-client.ts) mantiene un `PrismaClient`
por schema, con la URL `?schema=tenant_x&connection_limit=3`, en una caché LRU de 12 clientes.
Cuando se excede, desconecta el menos usado. Ambos valores se ajustan con `TENANT_DB_MAX_CLIENTS` y
`TENANT_DB_CONNECTION_LIMIT`; la API registra el tope resultante al arrancar.

No se usa `SET search_path`: el pool de Prisma reutiliza conexiones entre requests y el
`search_path` de un request podría quedar puesto para el siguiente, de otra clínica. Ver
[ADR 0003](../adr/0003-cliente-prisma-por-schema.md).

**Capacidad.** Con los valores por defecto, una instancia de la API abre como máximo
12 × 3 = 36 conexiones de clínicas y 3 de `public`. Al publicar una versión conviven la instancia vieja y la
nueva (78), dentro del `max_connections` por defecto de Postgres (100). La cuenta a cuidar es:

```
instancias de la API (el doble al publicar) × TENANT_DB_MAX_CLIENTS × TENANT_DB_CONNECTION_LIMIT
  + conexiones de public y migraciones  <  max_connections
```

Si hay más clínicas activas a la vez que `TENANT_DB_MAX_CLIENTS`, los clientes rotan (crear uno
cuesta unos milisegundos). Para crecer más allá, sube `max_connections` o pon un pooler (PgBouncer)
en modo transacción delante de la API, sin usarlo para las migraciones.

## Reglas para escribir código del dominio

- En la API, usa siempre el `db` de `@CurrentContext()`. Nunca crees un `PrismaClient` en un service.
- `publicPrisma` es solo para `public.tenants`. Ningún dato clínico va en `public`.
- Una tabla nueva del dominio va en `prisma/tenant/schema.prisma`; su migración llega a las clínicas
  existentes con `pnpm db:migrate:tenants` (ver [operación](../operacion/clinicas-y-migraciones.md)).
- Las migraciones deben poder aplicarse sobre clínicas con datos: columnas nuevas con default o
  nulas, y backfill dentro de la misma migración (ejemplo: `20261207000000_patients_search_name`).
