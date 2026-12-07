# MedicalOS

SaaS multi-tenant para la gestión de consultorios y clínicas en México.

Monorepo con Turborepo + pnpm:

| Ruta | Contenido |
|---|---|
| `apps/web` | Portal del personal clínico (Next.js 16 + Clerk, puerto 3000) |
| `apps/api` | API (NestJS 10, puerto 3001) |
| `packages/@medicalos/db` | Prisma: schema `public` (tenants) y schema de dominio por tenant |
| `packages/@medicalos/types` | Enums, interfaces y límites por plan compartidos |
| `packages/@medicalos/{ui,trpc,validations}` | Reservados para sus fases |
| `packages/config-typescript` | tsconfig base compartidos |

## Entorno local

Requisitos: Node 22, pnpm 10, Docker Desktop.

```sh
cp .env.example .env          # valores por defecto apuntan a docker-compose
pnpm install                  # también genera los clientes de Prisma
pnpm db:up                    # Postgres 16 + Redis 7
pnpm db:migrate               # aplica migraciones de public y tenant_template
pnpm dev                      # web en :3000, api en :3001 (GET /health)
```

Las apps leen el `.env` de la raíz (vía `dotenv-cli`). No pongas `NODE_ENV` ahí: Next y Nest lo manejan.

### Dar de alta una clínica

Cada clínica es una organización de Clerk. Crea la organización y tu usuario en el dashboard de Clerk y luego:

```sh
pnpm db:tenant:provision --slug clinicaabc --name "Clínica ABC" --org org_xxx \
  --admin-clerk-id user_xxx --admin-email tu@correo.mx --admin-first-name Ana --admin-last-name Pérez
```

En local abre `http://clinicaabc.localhost:3000`: el subdominio selecciona la clínica.
```

### Migrar todas las clínicas

`pnpm db:migrate` solo aplica las migraciones a `tenant_template`. Para llevarlas a cada clínica
registrada en `public.tenants` (en local y en cada deploy, antes de que el código nuevo reciba tráfico):

```sh
pnpm db:migrate:tenants             # migra una por una y se detiene al primer error
pnpm db:migrate:tenants --dry-run   # solo lista qué schemas migraría
```

## Paquetes compartidos

`types`, `db`, `validations` y `trpc` se compilan con `tsup` a `dist/` (CJS para Nest, ESM para Next;
`db` solo CJS porque el cliente Prisma generado es CJS). Turbo los construye antes que las apps
(`dependsOn: ["^build"]`) y en `pnpm dev` corren en `--watch`. `ui` se consume como fuente vía
`transpilePackages` porque solo lo usa Next.

## Multi-tenancy (schema por tenant)

- `prisma/public/schema.prisma`: solo la tabla `tenants` en el schema `public`.
- `prisma/tenant/schema.prisma`: tablas del dominio. Las migraciones se generan contra el schema
  `tenant_template` y su SQL no está calificado por schema, así que se aplica igual a cada
  `tenant_<slug>` con `prisma migrate deploy` apuntando `?schema=` a ese tenant.

## Autenticación y tenant en la API

Todo endpoint es privado salvo los marcados con `@Public()`. El `AuthGuard` global:

1. Resuelve el slug de la clínica desde el header `X-Tenant-Slug` (lo manda el web) o el subdominio
   del host bajo `TENANT_BASE_DOMAIN`, y la busca en `public.tenants` (bloquea `SUSPENDED`/`CANCELLED`).
2. Verifica el token de Clerk (`Authorization: Bearer …`).
3. Exige que la organización activa del token sea `tenants.clerk_organization_id`; el slug solo
   selecciona, la autorización la da Clerk.
4. Carga el usuario de `users` en el schema del tenant y adjunta `{ tenant, user, db }` al request
   (`@CurrentContext()`); `db` es un PrismaClient ya apuntando al schema del tenant.

`@Roles('CLINIC_ADMIN', …)` restringe por `users.role`. No se usa `SET search_path`: con el pool de
Prisma el schema podría filtrarse entre requests; en su lugar hay un cliente por schema (LRU acotado).

## Auditoría (NOM-024)

Los endpoints que leen o modifican datos de pacientes se marcan con `@Audit()`:

```ts
@Get(':id')
@Audit({ action: 'patient.read', entityType: 'Patient' })            // id desde params.id
@Post()
@Audit({ action: 'patient.create', entityType: 'Patient', entityId: 'response.id' })
```

El `AuditInterceptor` escribe en `audit_logs` del tenant (usuario, acción, entidad, IP y solo los
**nombres** de los campos enviados, nunca sus valores). Si la escritura falla, la respuesta falla.
En la base, un trigger hace la tabla append-only: rechaza `UPDATE` y `DELETE`.

## CI

`.github/workflows/ci.yml` corre en cada PR: `typecheck`, `test` y `build`, y aplica las
migraciones en un Postgres limpio verificando que los `schema.prisma` no tengan cambios sin migración.
