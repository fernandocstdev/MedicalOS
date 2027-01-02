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
Clerk (en Clerk todos son `org:member`).

### Invitar al personal

1. En **Configuración → Usuarios** el administrador captura nombre, correo y rol (`POST /users`).
2. La API crea una invitación de Clerk a la organización con destino
   `https://<slug>.<dominio>/invitacion` (`APP_URL` con el subdominio de la clínica) y guarda la fila
   en `users` sin `clerk_id` (invitación pendiente).
3. La persona abre el correo; [`/invitacion`](../../apps/web/app/invitacion/page.tsx) muestra el
   registro o el inicio de sesión de Clerk según `__clerk_status`, y Clerk la agrega a la organización.
4. En su primer request, el `AuthGuard` no la encuentra por `clerk_id`: lee sus correos
   **verificados** en Clerk y liga la fila pendiente con ese correo (paso 5 de abajo).

Desactivar (`is_active = false`) corta el acceso al momento pero no la saca de la organización en
Clerk, así que reactivar no requiere otra invitación. Una invitación pendiente no se desactiva: se
cancela (se revoca en Clerk y se borra la fila). En producción, el dominio del portal debe estar en
los orígenes de redirección permitidos de Clerk.

## En el web

- [`proxy.ts`](../../apps/web/proxy.ts): `clerkMiddleware` protege todo excepto `/sign-in`, `/sign-up`
  y `/aviso-de-privacidad` (la consulta el paciente, sin cuenta).
- Sin sesión, solo una carga de página se manda a `/sign-in`; las peticiones internas de Next reciben 401. El token dura
  un minuto y puede vencer entre guardar y pedir la página siguiente: con el 401, Next carga la página completa, que lo renueva.
- [`instrumentation-client.ts`](../../apps/web/instrumentation-client.ts): si el token venció al guardar, lo renueva y repite
  el envío una vez. No guarda doble: `proxy.ts` rechaza el primero antes de ejecutar la acción, también si al token le quedan
  menos de 5 segundos.
- [`(clinica)/layout.tsx`](<../../apps/web/app/(clinica)/layout.tsx>): sin organización activa,
  redirige a [`/seleccionar-clinica`](../../apps/web/app/seleccionar-clinica/page.tsx) (componente
  `OrganizationList` de Clerk). Con organización, llama a `GET /me`. Si responde 403,
  [`no-access.tsx`](<../../apps/web/app/(clinica)/no-access.tsx>) dice con qué cuenta entró y deja cambiarla,
  o activar esta clínica si la cuenta es de varias.
- La UI oculta acciones según el rol (por ejemplo, "Dar de baja" solo para administradores), pero
  eso es solo presentación: quien decide es la API.

## En la API

Tres guards globales, registrados en este orden en
[`auth.module.ts`](../../apps/api/src/auth/auth.module.ts): `AuthGuard`, `RateLimitGuard` y
`RolesGuard`.

### `AuthGuard`

[`auth.guard.ts`](../../apps/api/src/auth/auth.guard.ts). Todo endpoint es privado salvo los
marcados con `@Public()` (hoy `GET /health`, `GET /clinic/privacy-notice` y
`POST /webhooks/stripe`, que valida la firma de Stripe). Los endpoints de la
cuenta (`/account`, fuera de cualquier clínica) llevan `@SessionOnly()`: solo verifican el token y
que su `azp` sea uno de `CLERK_AUTHORIZED_PARTIES`, y adjuntan `request.session`
([registro de clínicas](registro-de-clinicas.md)).

1. Resuelve el tenant por slug. No existe → 404. `SUSPENDED` → 403.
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
5. Busca el usuario por `clerk_id` en el schema del tenant. Si no existe, intenta ligar una
   invitación pendiente: busca una fila activa sin `clerk_id` cuyo correo sea uno de los verificados
   de la cuenta en Clerk y le asigna el `clerk_id`. Sin usuario o con `is_active = false` → 403.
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

### `ReadOnlyGuard`

[`read-only.guard.ts`](../../apps/api/src/auth/read-only.guard.ts). Con la prueba vencida o la suscripción
terminada, los cambios responden 402 (`TRIAL_ENDED` o `SUBSCRIPTION_ENDED`). Un endpoint que deba seguir disponible lleva `@AllowedInReadOnly()`; la lista está en
[prueba gratis](registro-de-clinicas.md#prueba-gratis) y una prueba automática la fija.

## Roles actuales

| Rol | Etiqueta en UI | Hoy puede |
|---|---|---|
| `CLINIC_ADMIN` | Administrador | Todo, incluida la baja de pacientes, el alta de médicos y las solicitudes ARCO |
| `DOCTOR` | Médico | Ver, crear y editar pacientes; agendar y llevar el estado de las citas; editar **su propio** horario y bloqueos |
| `RECEPTIONIST` | Recepción | Ver, crear y editar pacientes; agendar y llevar el estado de las citas; editar horarios y bloqueos de cualquier médico; cobrar y manejar la caja |
| `ASSISTANT` | Asistente | Ver, crear y editar pacientes; agendar y llevar el estado de las citas |
| `NURSE` | Enfermería | Lo mismo que Asistente, más la información médica de la ficha y los signos vitales de las consultas (no la nota) |
| `ACCOUNTANT` | Contador | Solo la lista de pacientes (datos mínimos), sin ficha ni edición ni agenda, la consulta de cobros y caja y el reporte de ingresos |

Los grupos de roles por permiso (`PATIENT_RECORD_ROLES`, `PATIENT_DELETE_ROLES`, `CLINIC_SETTINGS_ROLES`,
`USER_ADMIN_ROLES`…), la lista de roles (`USER_ROLES`) y las etiquetas (`ROLE_LABELS`) viven en [`@medicalos/types`](../../packages/@medicalos/types/src/roles.ts): la API
los usa en `@Roles()` y el web para ocultar enlaces y botones. Un permiso nuevo se agrega ahí, no con
listas de roles sueltas en cada endpoint.

Agregar un rol implica: valor nuevo en el enum `UserRole` (Prisma), en `UserRoleName` y `USER_ROLES`
(`@medicalos/types`) y en `userRoleSchema` (`@medicalos/validations`), migración, etiqueta en
`ROLE_LABELS`, descripción en `ROLE_HINTS` del web, decidir en qué grupos entra y actualizar la matriz
de abajo y sus tests (`users.controller.spec.ts` comprueba que las tres listas coincidan).

## Matriz de permisos por endpoint

Mantener esta tabla al agregar endpoints. La de pacientes está verificada por
[`patients.controller.spec.ts`](../../apps/api/src/patients/patients.controller.spec.ts) y la de
solicitudes ARCO por [`arco.controller.spec.ts`](../../apps/api/src/arco/arco.controller.spec.ts) y
la de sucursales por [`branches.controller.spec.ts`](../../apps/api/src/branches/branches.controller.spec.ts) y la de
servicios por [`services.controller.spec.ts`](../../apps/api/src/services/services.controller.spec.ts) y la de
usuarios por [`users.controller.spec.ts`](../../apps/api/src/users/users.controller.spec.ts) y la de
información médica por [`medical-record.spec.ts`](../../apps/api/src/patients/medical-record.spec.ts) y la de cobros y caja por
[`billing.spec.ts`](../../apps/api/src/billing/billing.spec.ts) y la de cambios, etiquetas y pagos del paciente por
[`patient-changes.spec.ts`](../../apps/api/src/patients/patient-changes.spec.ts) y la de archivos por
[`patient-files.spec.ts`](../../apps/api/src/patients/patient-files.spec.ts) y la de reportes por
[`reports.spec.ts`](../../apps/api/src/reports/reports.spec.ts) y la de presupuestos por
[`quotes.spec.ts`](../../apps/api/src/quotes/quotes.spec.ts).
Enfermería tiene los mismos permisos que Asistente en toda la tabla, salvo la información médica de la
ficha y su historial de cambios (`MEDICAL_INFO_ROLES`), que ve y edita como Médico, y las [consultas](#consultas).

| Endpoint | Admin | Médico | Recepción | Asistente | Contador |
|---|:-:|:-:|:-:|:-:|:-:|
| `GET /me` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `GET /patients` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `GET /patients/:id` | ✓ | ✓ | ✓ | ✓ | — |
| `POST /patients` | ✓ | ✓ | ✓ | ✓ | — |
| `PATCH /patients/:id` | ✓ | ✓ | ✓ | ✓ | — |
| `POST /patients/:id/uploads`, `/files`; `PUT`, `DELETE /patients/:id/photo` | ✓ | ✓ | ✓ | ✓ | — |
| `GET /patients/:id/files`, `GET /patient-files/:id/link` | ✓ | ✓ | administrativos | administrativos | — |
| `PATCH /patients/:id/files/:fileId` | Según la [consulta](#consultas) | Según la consulta | — | — | — |
| `DELETE /patients/:id/files/:fileId` | ✓ | los que subió | los administrativos que subió | los administrativos que subió | — |
| `DELETE /patients/:id` | ✓ | — | — | — | — |
| `GET /patients/:id/export` | ✓ | — | — | — | — |
| `GET /patients/:id/medical`, `PATCH …/medical/history`, `POST`/`DELETE …/medical/allergies`, `POST`/`DELETE …/medical/medications` | ✓ | ✓ | — | — | — |
| `GET /patients/:id/changes` | ✓ | ✓ | — | — | — |
| `GET /patient-tags` | ✓ | ✓ | ✓ | ✓ | — |
| `POST /patient-tags`, `PATCH`/`DELETE /patient-tags/:id` | ✓ | — | — | — | — |
| `GET /patients/:id/encounters`, `GET /patients/:id/evolution`, `POST /encounters`, `GET /encounters/:id`, `POST`/`DELETE /encounters/:id/vital-signs` | Ver abajo | Ver abajo | — | — | — |
| `PATCH /encounters/:id`, `POST /encounters/:id/signature`, `POST /encounters/:id/addenda` | Ver abajo | Ver abajo | — | — | — |
| `GET /consent-templates` | ✓ | ✓ (no Enfermería) | — | — | — |
| `POST /consent-templates`, `PUT`/`DELETE /consent-templates/:id` | ✓ | — | — | — | — |
| `/note-templates` (las propias) | ✓ | ✓ (no Enfermería) | — | — | — |
| `GET /patients/:id/dental-chart` | ✓ | ✓ (no Enfermería) | — | — | — |
| `POST`/`DELETE /encounters/:id/dental-chart…` | Ver abajo | Ver abajo | — | — | — |
| `GET /patients/:id/documents`, `GET`/`POST /encounters/:id/documents`, `GET /documents/:id`, `POST /documents/:id/cancellation`, `PUT /documents/:id/signed-file` | Ver abajo | Ver abajo | — | — | — |
| `GET /specialties` | ✓ | ✓ | ✓ | ✓ | — |
| `PATCH /clinic/privacy-notice`, `PATCH /clinic/settings`, `GET` y `PATCH /clinic/reminders`, `/clinic/logo`, `/forms`, `GET /clinic/onboarding`, `POST /clinic/onboarding/*` | ✓ | — | — | — | — |
| `GET /users`, `GET /users/:id`, `POST /users`, `PATCH /users/:id`, `POST`/`DELETE /users/:id/invitation` | ✓ | — | — | — | — |
| `GET /providers`, `GET /providers/:id`, `GET /providers/availability`, `GET /providers/:id/availability` | ✓ | ✓ | ✓ | ✓ | — |
| `POST /providers`, `PATCH /providers/:id` | ✓ | — | — | — | — |
| `PUT /providers/:id/schedule`, `POST`/`DELETE /providers/:id/blocks` | ✓ | Solo el suyo | ✓ | — | — |
| `GET /appointments`, `GET /appointments/:id`, `POST /appointments`, `PATCH /appointments/:id`, `PATCH /appointments/:id/status` | ✓ | ✓ | ✓ | ✓ | — |
| `GET /branches` | ✓ | ✓ | ✓ | ✓ | — |
| `GET /services` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `POST /services`, `PATCH /services/:id` | ✓ | — | — | — | — |
| `POST /branches`, `PATCH /branches/:id`, `POST /branches/:id/rooms`, `PATCH /branches/:id/rooms/:roomId` | ✓ | — | — | — | — |
| `GET /charges`, `GET /charges/:id`, `GET /patients/:id/payments`, `GET /cash-sessions`, `GET /cash-sessions/:id` | ✓ | — | ✓ | — | ✓ |
| `POST /charges`, `POST /charges/:id/payments`, `POST /cash-sessions`, `POST /cash-sessions/:id/movements`, `POST /cash-sessions/:id/closing` | ✓ | — | ✓ | — | — |
| `POST /charges/:id/refunds`, `PATCH /charges/:id/discount`, `POST /charges/:id/cancellation` | ✓ | — | — | — | — |
| `GET /patients/:id/quotes`, `GET /quotes/:id`, `POST /quotes/:id/acceptance`, `POST /quotes/:id/rejection` | ✓ | ✓ (no Enfermería) | ✓ | — | — |
| `GET /patients/:id/quote-options`, `POST /patients/:id/quotes` | ✓ (descuento, solo aquí) | Si es dentista | — | — | — |
| `GET /quotes/to-charge`, `POST /quotes/:id/charge` | ✓ | — | ✓ | — | — |
| `POST /quotes/:id/cancellation` | ✓ | Los suyos | — | — | — |
| `GET /reports/income`, `GET /reports/payments` | ✓ | — | — | — | ✓ |
| `GET /reports/activity` | ✓ | — | — | — | — |
| `GET /audit-logs` | ✓ | — | — | — | — |
| `GET /encounters/drafts`, `GET /encounters/recent-patients`, `GET /encounters/frequent-diagnoses`, `GET /study-orders/pending` (lo propio) | ✓ | ✓ | — | — | — |
| `GET /arco-requests`, `GET /arco-requests/:id`, `POST /arco-requests`, `PATCH /arco-requests/:id/resolution` | ✓ | — | — | — | — |

"Solo el suyo": el `RolesGuard` deja pasar al médico y `ProvidersService` comprueba que el perfil
sea suyo (`canManageSchedule` en `@medicalos/types`); si no, 403.

### Consultas

El rol solo abre la puerta; qué se lee o edita se decide por consulta
([`encounter-access.ts`](../../apps/api/src/encounters/encounter-access.ts)):

| | Especialidad normal | Confidencial (psicología) |
|---|---|---|
| Quien atiende | Todo; edita y firma | Todo; edita y firma |
| Otro profesional de la misma especialidad | Lee y agrega adendas | Lee y agrega adendas |
| Otro médico, Administrador | Lee | Solo que existe |
| Enfermería | Signos vitales, antes de firmar | Solo que existe |

Un borrador solo lo cancela quien lo atiende. Cancelado, se lee con las mismas reglas y nadie lo cambia.

El odontograma lo leen Médico y Administrador, y lo cambia quien atiende una consulta dental antes de firmarla.

La evolución sigue la misma tabla: Enfermería ve las gráficas de signos vitales y no las del formulario, y lo medido en
una consulta confidencial solo aparece a quien puede leerla.

Los documentos (recetas, constancias) los lee quien lee completa la consulta, los emite quien la atiende y
los cancela quien podría agregarle una adenda, que es también quien liga los resultados de una orden de estudios.

Los [archivos de una consulta](archivos.md#de-una-consulta) los ven Médico, Administrador y Enfermería; si es
confidencial, solo quien lee la consulta completa.

Un administrador con perfil de médico cuenta como profesional de su especialidad. Como cambiar la
especialidad de un perfil da acceso a su apartado, ese cambio queda en la bitácora (`provider.update`).

## Pendiente

- Sincronizar con webhooks de Clerk la salida de un miembro de la organización con `users.is_active`.
- Permisos por sucursal.
