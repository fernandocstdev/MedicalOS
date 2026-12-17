# MedicalOS

SaaS multi-tenant para la gestión de consultorios y clínicas en México.

**Documentación completa en [`docs/`](docs/README.md)**: alcance y estado de cada módulo,
arquitectura, API, normativa (NOM-024, NOM-004, LFPDPPP) y guía de desarrollo.

Monorepo con Turborepo + pnpm:

| Ruta | Contenido |
|---|---|
| `apps/web` | Portal del personal clínico (Next.js 16 + Clerk, puerto 3000) |
| `apps/api` | API (NestJS 10, puerto 3001) |
| `packages/@medicalos/db` | Prisma: schema `public` (tenants) y schema de dominio por tenant |
| `packages/@medicalos/types` | Enums, interfaces y límites por plan compartidos |
| `packages/@medicalos/validations` | Esquemas Zod compartidos por web y API |
| `packages/@medicalos/ui` | Reservado para su fase |
| `packages/config-typescript` | tsconfig base compartidos |

## Entorno local

Requisitos: Node 22, pnpm 10, Docker Desktop.

```sh
cp .env.example .env          # valores por defecto apuntan a docker-compose
pnpm install                  # también genera los clientes de Prisma
pnpm db:up                    # Postgres 16 + Redis 7 + archivos (S3)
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

### Migrar todas las clínicas

`pnpm db:migrate` solo aplica las migraciones a `tenant_template`. Para llevarlas a cada clínica:

```sh
pnpm db:migrate:tenants             # migra una por una y se detiene al primer error
pnpm db:migrate:tenants --dry-run   # solo lista qué schemas migraría
```

Detalle en [Clínicas y migraciones](docs/operacion/clinicas-y-migraciones.md).

## Para seguir

| Tema | Documento |
|---|---|
| Schema por clínica, slug y clientes Prisma | [Multi-tenancy](docs/arquitectura/multi-tenancy.md) |
| Clerk, `AuthGuard`, `@Roles()` | [Autenticación y permisos](docs/arquitectura/autenticacion-y-permisos.md) |
| `@Audit()` y bitácora append-only | [Auditoría](docs/arquitectura/auditoria.md) |
| Endpoints | [Referencia de la API](docs/api/referencia.md) |
| Flujo de git, CI, convenciones, cómo agregar un módulo | [Guía de desarrollo](docs/desarrollo/guia.md) |
