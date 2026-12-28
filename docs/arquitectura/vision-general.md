# Visión general de la arquitectura

## Stack

| Capa | Tecnología |
|---|---|
| Portal web | Next.js 16 (App Router, Server Components y Server Actions), React 19, Tailwind CSS v4, shadcn/ui |
| Autenticación | Clerk (usuarios y organizaciones) |
| API | REST con NestJS 11 sobre Express ([ADR 0006](../adr/0006-api-rest.md)) |
| Validación | Zod, en un paquete compartido por web y API |
| Base de datos | PostgreSQL 16 con Prisma 5, un schema por clínica |
| Caché / colas | Redis 7: contadores de los [límites de uso](limites-de-uso.md) |
| Archivos | Almacenamiento privado compatible con S3 ([archivos](archivos.md)) |
| Monorepo | Turborepo + pnpm 10, Node 22 |
| CI | GitHub Actions |

El cobro de la suscripción usa Stripe ([detalle](suscripcion-y-cobro.md)) y los recordatorios de citas,
Resend ([detalle](recordatorios.md)). Reservado en `.env.example` pero sin código todavía: Twilio (SMS/WhatsApp).

## Monorepo

```
apps/
  web/                      Portal del personal clínico (puerto 3000)
  api/                      API REST (puerto 3001)
packages/
  @medicalos/db/            Schemas Prisma, migraciones, scripts de clínicas, registro de clientes
  @medicalos/types/         Enums, límites por plan, resolución del slug de la clínica
  @medicalos/validations/   Esquemas Zod (pacientes, agenda, citas)
  @medicalos/ui/            Reservado
  config-typescript/        tsconfig base
```

Los paquetes compartidos se compilan con `tsup` a `dist/` (CJS para Nest, ESM para Next; `db` solo
CJS porque el cliente de Prisma generado es CJS). Turbo los construye antes que las apps
(`dependsOn: ["^build"]`) y en `pnpm dev` corren en modo `--watch`.

## Componentes

```mermaid
flowchart LR
  Browser["Navegador<br/>clinicaabc.medicalos.mx"]
  Clerk["Clerk<br/>usuarios y organizaciones"]

  subgraph Web["apps/web (Next.js)"]
    Proxy["proxy.ts<br/>clerkMiddleware"]
    RSC["Server Components<br/>y Server Actions"]
    ApiClient["lib/api-client.ts<br/>apiFetch"]
  end

  subgraph Api["apps/api (NestJS)"]
    AuthGuard["AuthGuard"]
    RolesGuard["RolesGuard"]
    Controllers["Controllers"]
    Audit["AuditInterceptor"]
  end

  subgraph PG["PostgreSQL"]
    Public[("public.tenants")]
    TenantA[("tenant_clinicaabc")]
    TenantB[("tenant_otra")]
  end

  Browser --> Proxy --> RSC --> ApiClient
  Browser <-.sesión.-> Clerk
  ApiClient -- "Bearer token<br/>X-Tenant-Slug" --> AuthGuard
  AuthGuard -.verifica token.-> Clerk
  AuthGuard --> Public
  AuthGuard --> RolesGuard --> Controllers --> TenantA
  Controllers --> Audit --> TenantA
```

El navegador nunca llama a la API directamente: todas las llamadas salen del servidor de Next
(`apiFetch` es `server-only`), que adjunta el token de Clerk y el slug de la clínica.

## Recorrido de un request

Ejemplo: la recepcionista abre la ficha de un paciente en `clinicaabc.medicalos.mx/pacientes/<id>`.

1. **Next, `proxy.ts`.** `clerkMiddleware` exige sesión en toda ruta salvo `/sign-in` y `/sign-up`.
2. **Layout `(clinica)`.** Si la sesión no tiene organización activa, redirige a
   `/seleccionar-clinica`. Llama a `GET /me` para obtener usuario y clínica; si la API responde 403 o
   404 muestra un aviso en lugar de la pantalla.
3. **`apiFetch`.** Toma el token de Clerk y saca el slug del subdominio (`x-forwarded-host`, o `host`).
   Llama a `GET /patients/<id>` con `Authorization: Bearer …` y `X-Tenant-Slug: clinicaabc`.
4. **`AuthGuard` (global).** Busca la clínica en `public.tenants` (caché de 30 s), verifica el token
   con Clerk, exige que la organización del token sea la de la clínica y carga el usuario desde
   `tenant_clinicaabc.users`. Adjunta `{ tenant, user, db }` al request.
5. **`RolesGuard` (global).** Si el endpoint tiene `@Roles(...)`, compara con `user.role`.
6. **Pipes.** `ParseUUIDPipe` y `ZodValidationPipe` validan parámetros y cuerpo.
7. **Controller y service.** Leen con `db`, un `PrismaClient` que ya apunta al schema de la clínica.
8. **`AuditInterceptor`.** Como el endpoint tiene `@Audit({ action: 'patient.read' })`, escribe en
   `audit_logs` antes de devolver la respuesta. Si la escritura falla, el request falla.

Detalle de cada pieza:

- [Multi-tenancy](multi-tenancy.md): pasos 3, 4 y 7.
- [Autenticación y permisos](autenticacion-y-permisos.md): pasos 1, 2, 4 y 5.
- [Auditoría](auditoria.md): paso 8.

## Validaciones compartidas

Los esquemas Zod de [`@medicalos/validations`](../../packages/@medicalos/validations/src) se usan dos
veces con el mismo código:

- En el web, dentro de la Server Action, para devolver errores por campo sin ir a la API.
- En la API, con `ZodValidationPipe`, que responde 400 con `{ message, errors: [{ path, message }] }`.

Los esquemas también **normalizan**: CURP a mayúsculas, teléfono a 10 dígitos, correo a minúsculas.
Lo que se guarda es siempre la forma normalizada.
