# Guía de desarrollo

## Entorno local

Requisitos: Node 22, pnpm 10, Docker Desktop y una cuenta de Clerk (modo desarrollo).

```sh
cp .env.example .env          # completa CLERK_SECRET_KEY y NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
pnpm install                  # también genera los clientes de Prisma
pnpm db:up                    # Postgres 16 + Redis 7 + archivos (S3)
pnpm db:migrate               # migra public y tenant_template
pnpm db:tenant:provision …    # da de alta tu clínica de prueba (ver operación)
pnpm dev                      # web en :3000, api en :3001
```

Abre `http://<slug>.localhost:3000`: el subdominio selecciona la clínica. Los navegadores modernos
resuelven `*.localhost` sin tocar `/etc/hosts`.

Las apps leen el `.env` de la raíz vía `dotenv-cli`. No pongas `NODE_ENV` ahí: Next y Nest lo manejan.

## Scripts

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Web, API y paquetes en modo watch |
| `pnpm build` | Build de todo |
| `pnpm typecheck` | `tsc` en todos los paquetes (el web corre antes `next typegen`) |
| `pnpm test` | Jest en la API, Vitest en `validations` |
| `pnpm db:up` / `db:down` | Levanta o baja Postgres, Redis y el almacenamiento de archivos |
| `pnpm db:migrate` | `prisma migrate dev` sobre `public` y `tenant_template` |
| `pnpm db:migrate:tenants` | Aplica migraciones pendientes a cada clínica |
| `pnpm db:studio` | Prisma Studio sobre el schema de tenant |
| `pnpm db:tenant:provision` | Da de alta una clínica |

## Flujo de git

- `main` es la única rama larga. No hay `dev` ni `test`.
- Una rama corta por tarea, creada desde `main`: `feat/…`, `fix/…`, `chore/…`, `docs/…`.
- PR hacia `main`; se integra con CI en verde y **squash**.
- Commits en español con [Conventional Commits](https://www.conventionalcommits.org/es/) y scope
  cuando aplica: `feat(api): …`, `fix(web): …`, `feat(db): …`.
- El cuerpo del commit explica el porqué y las decisiones no obvias.

## CI

[`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) corre en cada PR y en `main`:

1. **Typecheck, tests y build.**
2. **Migraciones en Postgres limpio:** aplica `public` y `tenant_template`, registra una clínica de
   prueba y la migra con `migrate-tenants`, y falla si algún `schema.prisma` tiene cambios sin
   migración (`prisma migrate diff --exit-code`).

## Convenciones de código

- **Idioma.** Comentarios, docs, commits, rutas del web y textos de UI en español. Identificadores,
  rutas de la API y mensajes de error de la API en inglés.
- **Validación.** Todo input externo pasa por un esquema Zod de `@medicalos/validations`, usado en
  la Server Action y en la API.
- **Acceso a datos.** En la API, solo con el `db` de `@CurrentContext()`.
- **DTOs.** Los services convierten filas de Prisma a DTOs explícitos (fechas como string). No
  devuelvas el modelo de Prisma tal cual.
- **Web.** Server Components por defecto; mutaciones con Server Actions que llaman a `apiSend`.
  `apiFetch` es `server-only`: el token nunca llega al navegador.
- **UI.** Componentes de shadcn/ui en `apps/web/components/ui`; imports con el alias `@/`. Toda vista sigue el [sistema de diseño](linea-de-diseno.md).
- **Next 16.** Tiene cambios incompatibles con versiones anteriores. Antes de escribir código del
  web, revisa la guía correspondiente en `node_modules/next/dist/docs/` (ver
  [`apps/web/AGENTS.md`](../../apps/web/AGENTS.md)).

## Agregar un módulo del dominio

Usando Pacientes como referencia:

1. **Modelo.** Tablas en `prisma/tenant/schema.prisma`, luego `pnpm db:migrate` para generar la
   migración. Si hay clínicas con datos, la migración debe ser compatible (defaults, backfill).
   Actualiza [modelo de datos](../arquitectura/modelo-de-datos.md).
2. **Enums compartidos.** Si agregas enums, replícalos en `@medicalos/types`.
3. **Validaciones.** Esquemas Zod en `packages/@medicalos/validations/src/<modulo>.ts`, exportados
   en `index.ts`, con tests en Vitest.
4. **API.** `apps/api/src/<modulo>/` con module, controller y service; registra el módulo en
   `app.module.ts`. Aplica `@Roles()` y `@Audit()` donde toque y tests del service con Jest.
5. **Web.** Rutas en `apps/web/app/(clinica)/<ruta-en-español>/`, Server Actions en `actions.ts`
   y entrada en `main-nav.tsx`.
6. **Docs.** Endpoints en [referencia de la API](../api/referencia.md), fila en la
   [matriz de permisos](../arquitectura/autenticacion-y-permisos.md#matriz-de-permisos-por-endpoint)
   y estado en [alcance y estado](../producto/alcance-y-estado.md).
7. **Cumplimiento.** Recorre el checklist de [normativa](../cumplimiento/normativa.md).

## Pruebas

| Paquete | Herramienta | Qué se prueba hoy |
|---|---|---|
| `apps/api` | Jest + ts-jest (`*.spec.ts`) | Guards, verificador de Clerk, interceptor de auditoría, service de pacientes, slug |
| `@medicalos/validations` | Vitest (`*.test.ts`) | Esquemas de pacientes |
| `apps/web` | — | Sin pruebas todavía |

No hay pruebas de integración contra Postgres ni end-to-end; el job de migraciones de CI es la única
verificación con base real.
