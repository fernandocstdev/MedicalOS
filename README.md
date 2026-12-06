# MedicalOS

SaaS multi-tenant para la gestión de consultorios y clínicas en México.

Monorepo con Turborepo + pnpm:

| Ruta | Contenido |
|---|---|
| `apps/web` | Portal del personal clínico (Next.js 14, puerto 3000) |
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
