# Autenticación y permisos

La identidad la gestiona **Clerk**. Cada clínica es una **organización de Clerk**, y la pertenencia a
esa organización es lo que da acceso a sus datos. Por qué: [ADR 0002](../adr/0002-clerk-organizaciones.md).

## Piezas

| Pieza | Dónde | Responsabilidad |
|---|---|---|
| Usuario de Clerk | Clerk | Login, contraseña, MFA, sesiones |
| Organización de Clerk | Clerk | Una por clínica; el usuario elige la activa |
| `public.tenants.clerk_organization_id` | Postgres | Liga la organización con la clínica |
| `tenant_x.users` | Postgres | Usuario dentro de la clínica: `clerk_id`, `role`, `is_active` |

Un usuario necesita las dos cosas: ser miembro de la organización en Clerk **y** tener una fila
activa en `users` del schema de esa clínica. El rol que cuenta es el de `users.role`, no el rol de
Clerk.

## En el web

- [`proxy.ts`](../../apps/web/proxy.ts): `clerkMiddleware` protege todo excepto `/sign-in`, `/sign-up`
  y `/aviso-de-privacidad` (la consulta el paciente, sin cuenta).
- [`(clinica)/layout.tsx`](<../../apps/web/app/(clinica)/layout.tsx>): sin organización activa,
  redirige a [`/seleccionar-clinica`](../../apps/web/app/seleccionar-clinica/page.tsx) (componente
  `OrganizationList` de Clerk). Con organización, llama a `GET /me`.
- La UI oculta acciones según el rol (por ejemplo, "Dar de baja" solo para administradores), pero
  eso es solo presentación: quien decide es la API.

## En la API

Tres guards globales, registrados en este orden en
[`auth.module.ts`](../../apps/api/src/auth/auth.module.ts): `AuthGuard`, `RateLimitGuard` y
`RolesGuard`.

### `AuthGuard`

[`auth.guard.ts`](../../apps/api/src/auth/auth.guard.ts). Todo endpoint es privado salvo los
marcados con `@Public()` (hoy `GET /health` y `GET /clinic/privacy-notice`).

1. Resuelve el tenant por slug. No existe → 404. `SUSPENDED`/`CANCELLED` → 403.
2. Lee `Authorization: Bearer <token>` y lo verifica con Clerk (`verifyToken`: firma, expiración).
   Falta o es inválido → 401.
3. Valida el claim `azp` (origen donde se emitió el token) con
   [`isAuthorizedParty`](../../apps/api/src/auth/authorized-party.ts). Se acepta si es el subdominio
   de **la clínica del request** (`http(s)://<slug>.<TENANT_BASE_DOMAIN>[:puerto]`), uno de los
   orígenes exactos de `CLERK_AUTHORIZED_PARTIES` (default `APP_URL`), o si el token no trae `azp`
   (mismo criterio que Clerk). Otro origen, incluido el subdominio de otra clínica → 401.
   No se usa `authorizedParties` de Clerk porque solo admite una lista exacta y cada clínica tiene su
   propio subdominio.
4. Compara la organización del token (`o.id` en tokens v2, `org_id` en v1) con
   `tenant.clerkOrganizationId`. No coincide → 403.
5. Busca el usuario por `clerk_id` en el schema del tenant. No existe o `is_active = false` → 403.
6. Adjunta `request.context = { tenant, user, db }`, accesible con `@CurrentContext()`.

### `RateLimitGuard`

Cuenta las peticiones por usuario (o por clínica en los endpoints públicos) y responde 429 al pasar
el límite. Va antes del `RolesGuard` para que también cuenten los intentos sin permiso. Ver
[límites de uso](limites-de-uso.md).

### `RolesGuard`

[`roles.guard.ts`](../../apps/api/src/auth/roles.guard.ts). Sin `@Roles(...)` el endpoint queda
abierto a **cualquier usuario autenticado de la clínica**. Con `@Roles('CLINIC_ADMIN')` exige ese rol.

```ts
@Delete(':id')
@Roles('CLINIC_ADMIN')
remove(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) { … }
```

## Roles actuales

| Rol | Etiqueta en UI | Hoy puede |
|---|---|---|
| `CLINIC_ADMIN` | Administrador | Todo, incluida la baja de pacientes, el alta de médicos y las solicitudes ARCO |
| `DOCTOR` | Médico | Ver, crear y editar pacientes; agendar y llevar el estado de las citas; editar **su propio** horario y bloqueos |
| `RECEPTIONIST` | Recepción | Ver, crear y editar pacientes; agendar y llevar el estado de las citas; editar horarios y bloqueos de cualquier médico |
| `ASSISTANT` | Asistente | Ver, crear y editar pacientes; agendar y llevar el estado de las citas |
| `ACCOUNTANT` | Contador | Solo la lista de pacientes (datos mínimos), sin ficha ni edición ni agenda. Su acceso real llega con Pagos y Reportes |

Los grupos de roles por permiso (`PATIENT_RECORD_ROLES`, `PATIENT_DELETE_ROLES`, `CLINIC_SETTINGS_ROLES`) y las etiquetas
(`ROLE_LABELS`) viven en [`@medicalos/types`](../../packages/@medicalos/types/src/roles.ts): la API
los usa en `@Roles()` y el web para ocultar enlaces y botones. Un permiso nuevo se agrega ahí, no con
listas de roles sueltas en cada endpoint.

Agregar un rol implica: valor nuevo en el enum `UserRole` (Prisma y `@medicalos/types`), migración,
etiqueta en `ROLE_LABELS`, decidir en qué grupos entra y actualizar la matriz de abajo y su test.

## Matriz de permisos por endpoint

Mantener esta tabla al agregar endpoints. La de pacientes está verificada por
[`patients.controller.spec.ts`](../../apps/api/src/patients/patients.controller.spec.ts) y la de
solicitudes ARCO por [`arco.controller.spec.ts`](../../apps/api/src/arco/arco.controller.spec.ts) y
la de sucursales por [`branches.controller.spec.ts`](../../apps/api/src/branches/branches.controller.spec.ts) y la de
servicios por [`services.controller.spec.ts`](../../apps/api/src/services/services.controller.spec.ts).

| Endpoint | Admin | Médico | Recepción | Asistente | Contador |
|---|:-:|:-:|:-:|:-:|:-:|
| `GET /me` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `GET /patients` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `GET /patients/:id` | ✓ | ✓ | ✓ | ✓ | — |
| `POST /patients` | ✓ | ✓ | ✓ | ✓ | — |
| `PATCH /patients/:id` | ✓ | ✓ | ✓ | ✓ | — |
| `DELETE /patients/:id` | ✓ | — | — | — | — |
| `GET /patients/:id/export` | ✓ | — | — | — | — |
| `PATCH /clinic/privacy-notice` | ✓ | — | — | — | — |
| `GET /users` | ✓ | — | — | — | — |
| `GET /providers`, `GET /providers/:id`, `GET /providers/:id/availability` | ✓ | ✓ | ✓ | ✓ | — |
| `POST /providers`, `PATCH /providers/:id` | ✓ | — | — | — | — |
| `PUT /providers/:id/schedule`, `POST`/`DELETE /providers/:id/blocks` | ✓ | Solo el suyo | ✓ | — | — |
| `GET /appointments`, `GET /appointments/:id`, `POST /appointments`, `PATCH /appointments/:id/status` | ✓ | ✓ | ✓ | ✓ | — |
| `GET /branches` | ✓ | ✓ | ✓ | ✓ | — |
| `GET /services` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `POST /services`, `PATCH /services/:id` | ✓ | — | — | — | — |
| `POST /branches`, `PATCH /branches/:id`, `POST /branches/:id/rooms`, `PATCH /branches/:id/rooms/:roomId` | ✓ | — | — | — | — |
| `GET /arco-requests`, `GET /arco-requests/:id`, `POST /arco-requests`, `PATCH /arco-requests/:id/resolution` | ✓ | — | — | — | — |

"Solo el suyo": el `RolesGuard` deja pasar al médico y `ProvidersService` comprueba que el perfil
sea suyo (`canManageSchedule` en `@medicalos/types`); si no, 403.

## Pendiente

- Alta, baja y cambio de rol de usuarios desde la app. Hoy el script crea solo al admin inicial; los
  demás usuarios (y sus roles) se insertan a mano en `users` del schema de la clínica.
- Sincronizar con webhooks de Clerk la salida de un miembro de la organización con `users.is_active`.
- Permisos más finos que el rol (por ejemplo, que recepción no vea notas clínicas).
