# Referencia de la API

API REST en NestJS. En local: `http://localhost:3001`. Todas las respuestas son JSON.

## Headers

| Header | Obligatorio | Valor |
|---|---|---|
| `Authorization` | Sí, salvo `/health` | `Bearer <token de sesión de Clerk>` con una organización activa |
| `X-Tenant-Slug` | Sí, salvo que el host sea `<slug>.<TENANT_BASE_DOMAIN>` | Slug de la clínica |
| `Content-Type` | En `POST`/`PATCH` | `application/json` |

CORS solo acepta el origen `APP_URL`. En la práctica la API la llama el servidor de Next, no el navegador.

## Errores

| Código | Cuándo | Cuerpo |
|---|---|---|
| 400 | Falla la validación | `{ "message": "Validation failed", "errors": [{ "path": "phone", "message": "Teléfono de 10 dígitos" }] }` |
| 401 | Sin token o token inválido | Formato estándar de Nest |
| 403 | Clínica suspendida/cancelada, token de otra organización, usuario inactivo, rol insuficiente, límite del plan | `{ "message": "…" }` |
| 404 | Clínica no indicada o inexistente; recurso inexistente o dado de baja | `{ "message": "…" }` |
| 409 | CURP o cédula duplicada; usuario que ya es médico; conflictos de agenda (ver [Citas](#citas)) | `{ "message": "A patient with this CURP already exists" }` |
| 429 | Se pasó el límite de peticiones por minuto. Incluye `Retry-After` | `{ "statusCode": 429, "code": "RATE_LIMITED", "message": "Too many requests" }` |

Los mensajes de error de la API están en inglés y no son para el usuario final: el web los traduce.

Las respuestas llevan `RateLimit-Limit`, `RateLimit-Remaining` y `RateLimit-Reset`. Los límites
están en [límites de uso](../arquitectura/limites-de-uso.md).

## `GET /health`

Pública y sin límite de uso. Responde `{ "status": "ok" }`.

## `GET /me`

Usuario y clínica de la sesión.

```json
{
  "user":   { "id": "…", "email": "ana@clinica.mx", "firstName": "Ana", "lastName": "Pérez", "role": "CLINIC_ADMIN" },
  "tenant": { "slug": "clinicaabc", "name": "Clínica ABC", "status": "ACTIVE", "plan": "STARTER", "timezone": "America/Mexico_City" }
}
```

## Clínica

### `GET /clinic/privacy-notice`

**Pública** (no requiere token; sí `X-Tenant-Slug` o subdominio). Datos del responsable para armar el
aviso de privacidad. 404 si la clínica no existe o está suspendida/cancelada.

```json
{
  "clinicName": "Clínica ABC", "legalName": "Clínica ABC, S.C.",
  "privacyAddress": "Av. Reforma 100, …", "privacyEmail": "privacidad@clinicaabc.mx",
  "privacyPhone": null, "updatedAt": "2026-12-01T18:00:00.000Z", "complete": true
}
```

`complete` es `true` cuando razón social, domicilio y correo están capturados.

### `PATCH /clinic/privacy-notice`

Solo `CLINIC_ADMIN`. Cuerpo: `legalName`, `privacyAddress`, `privacyEmail` (obligatorios) y
`privacyPhone` (opcional). Actualiza la fecha del aviso. Auditado (`clinic.privacy_notice.update`).

## Pacientes

Validaciones en [`patient.ts`](../../packages/@medicalos/validations/src/patient.ts).

### Objeto `Patient`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `firstName`, `lastName` | string | 1–100 caracteres, sin espacios a los lados |
| `dateOfBirth` | `AAAA-MM-DD` | Fecha real, desde 1900, no futura |
| `sex` | `MALE` \| `FEMALE` \| `OTHER` | |
| `curp` | string \| null | 18 caracteres, formato oficial, se guarda en mayúsculas |
| `phone` | string | Acepta espacios, guiones y `+52`; se guarda como 10 dígitos |
| `email` | string \| null | Se guarda en minúsculas |
| `consentGivenAt` | ISO 8601 \| null | Momento del consentimiento de privacidad |
| `createdAt`, `updatedAt` | ISO 8601 | |

En campos opcionales, `""` equivale a `null`.

### `GET /patients`

Lista paginada de pacientes activos, ordenada por apellido y nombre. Sin auditoría. Todos los roles.

| Query | Default | Notas |
|---|---|---|
| `q` | — | Hasta 100 caracteres. Ver búsqueda abajo |
| `page` | 1 | |
| `pageSize` | 20 | Máximo 100 |

Respuesta: `{ items, total, page, pageSize }`. Cada item es un **resumen sin CURP ni correo**:
`id`, `firstName`, `lastName`, `dateOfBirth`, `sex`, `phone`.

Búsqueda:

- Si `q` tiene forma de teléfono (`55 1234`, `+52 55-1234-5678`), busca esos dígitos dentro del
  teléfono (mínimo 3 dígitos; quita el `52` inicial si quedan 10).
- Si no, cada palabra (hasta 5) debe aparecer en el nombre completo sin acentos ni mayúsculas.
  Una palabra de 18 caracteres también se compara como CURP exacta.

### `GET /patients/:id`

Ficha completa. 404 si no existe o está dada de baja. Auditado (`patient.read`). Todos los roles
salvo Contador (403).

### `POST /patients`

Cuerpo: todos los campos editables más `"privacyConsent": true` (obligatorio, LFPDPPP). No acepta
campos desconocidos. Responde el `Patient` creado. Auditado (`patient.create`). Todos los roles
salvo Contador.

Errores propios: 403 si se alcanzó `maxPatients` del plan; 409 si la CURP ya existe.

### `PATCH /patients/:id`

Cuerpo: uno o más campos editables (sin `privacyConsent`). Responde el `Patient` actualizado.
Auditado (`patient.update`, con los nombres de los campos enviados). Todos los roles salvo Contador.

### `DELETE /patients/:id`

Solo `CLINIC_ADMIN`. Baja lógica (`deleted_at`); el registro se conserva. Responde `{ "id": "…" }`.
Auditado (`patient.delete`).

## Usuarios

### `GET /users`

Solo `CLINIC_ADMIN`. Personal activo de la clínica, ordenado por apellido: `id`, `firstName`,
`lastName`, `email`, `role` y `providerId` (`null` si no tiene perfil de médico). Lo usa el alta de
médicos; el alta de usuarios llegará con el módulo de Usuarios y permisos.

## Agenda

Validaciones en [`agenda.ts`](../../packages/@medicalos/validations/src/agenda.ts). Todos los
endpoints de `/providers` exigen un rol de agenda (todos salvo Contador). Las horas de horarios y
bloqueos se capturan en la hora local de la clínica (`tenant.timezone`); los instantes se responden
en ISO 8601 UTC.

### Objeto `Provider`

| Campo | Tipo | Notas |
|---|---|---|
| `id`, `userId` | uuid | |
| `firstName`, `lastName` | string | Del usuario |
| `specialty` | string | 1–100 caracteres |
| `licenseNumber` | string | Cédula profesional, 6 a 8 dígitos, única |
| `defaultDuration` | número | Minutos, múltiplo de 5, de 5 a 240 |

### `GET /providers`

Médicos con usuario activo, ordenados por apellido.

### `GET /providers/:id`

`Provider` más `schedule` (`[{ dayOfWeek, startTime, endTime }]`, 0 = domingo) y `blocks` vigentes
o futuros (`[{ id, startsAt, endsAt, reason }]`).

### `GET /providers/:id/availability?date=AAAA-MM-DD&duration=30`

Espacios libres de un día. `duration` es opcional (por defecto la del médico).

```json
{
  "providerId": "…", "date": "2026-12-14", "timeZone": "America/Mexico_City", "durationMinutes": 30,
  "schedule": [{ "startTime": "09:00", "endTime": "14:00" }],
  "blocks":   [],
  "slots":    [{ "startsAt": "2026-12-14T15:00:00.000Z", "endsAt": "2026-12-14T15:30:00.000Z" }]
}
```

Cada turno se divide en espacios de `durationMinutes` desde su inicio; se quitan los que ya
empezaron y los que tocan un bloqueo o una cita no cancelada.

### `POST /providers`

Solo `CLINIC_ADMIN`. Cuerpo: `userId` (usuario activo con rol `DOCTOR` o `CLINIC_ADMIN`),
`specialty`, `licenseNumber`, `defaultDuration`. Auditado (`provider.create`). Errores: 400 si el
rol no puede ser médico, 403 si se alcanzó `maxDoctors` del plan, 404 si el usuario no existe o está
inactivo, 409 si ya es médico o la cédula está registrada.

### `PATCH /providers/:id`

Solo `CLINIC_ADMIN`. Uno o más de `specialty`, `licenseNumber`, `defaultDuration`. Auditado
(`provider.update`).

### `PUT /providers/:id/schedule`

Administración, Recepción o el propio médico. Cuerpo: `{ "intervals": [{ "dayOfWeek": 1,
"startTime": "09:00", "endTime": "14:00" }] }`, hasta 50. **Reemplaza** el horario completo; sin
empalmes el mismo día. Responde los turnos guardados. Auditado (`provider.schedule.update`).

### `POST /providers/:id/blocks`

Mismos roles. Cuerpo: `startsAt` y `endsAt` en hora local (`AAAA-MM-DDTHH:mm`, fin posterior al
inicio, hasta un año) y `reason` opcional (200 caracteres). Responde el bloqueo. Auditado
(`schedule_block.create`).

### `DELETE /providers/:id/blocks/:blockId`

Mismos roles. Responde `{ "id": "…" }`. Auditado (`schedule_block.delete`).

## Citas

Validaciones en [`appointment.ts`](../../packages/@medicalos/validations/src/appointment.ts); estados
y transiciones en [`appointments.ts`](../../packages/@medicalos/types/src/appointments.ts). Todos los
endpoints de `/appointments` exigen un rol de agenda (todos salvo Contador).

### Objeto `Appointment`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `startsAt`, `endsAt` | ISO 8601 UTC | |
| `status` | enum | `PENDING`, `CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `NO_SHOW` |
| `reason` | string \| null | Motivo de la consulta, hasta 500 caracteres |
| `cancelledAt`, `cancellationReason` | ISO 8601 \| null, string \| null | Solo si se canceló |
| `createdAt` | ISO 8601 UTC | |
| `provider` | objeto | `id`, `firstName`, `lastName`, `specialty` |
| `patient` | objeto | `id`, `firstName`, `lastName`, `phone` |

### `GET /appointments?from=…&to=…&providerId=…&patientId=…`

Sin `patientId`, `from` y `to` (ISO 8601 con zona) son obligatorios, el rango es menor a 42 días y
la respuesta va en orden cronológico; incluye las canceladas. Con `patientId` el rango es opcional y
se responden las 100 más recientes primero. `providerId` filtra por médico.

### `GET /appointments/:id`

Una cita. Auditado (`appointment.read`).

### `POST /appointments`

Cuerpo: `providerId`, `patientId`, `startsAt` (ISO 8601 con zona), `durationMinutes` opcional (por
defecto la del médico) y `reason` opcional. Responde la cita en `PENDING`. Auditado
(`appointment.create`). 404 si el médico no existe o el paciente no existe o está dado de baja.

### `PATCH /appointments/:id/status`

Cuerpo: `status` (cualquiera salvo `PENDING`) y `cancellationReason` opcional (solo con
`CANCELLED`, hasta 500 caracteres). Responde la cita. Auditado (`appointment.status.update`).

### Conflictos (409)

Responden `{ "code": "…", "message": "…" }` para que la interfaz muestre su propio mensaje:

| `code` | Cuándo |
|---|---|
| `IN_PAST` | Agendar en un horario que ya empezó |
| `OUTSIDE_SCHEDULE` | La cita no cabe completa en un turno del médico ese día |
| `BLOCKED` | Se encima con un bloqueo de agenda |
| `SLOT_TAKEN` | Se encima con otra cita no cancelada del médico (también si dos personas agendan a la vez) |
| `INVALID_TRANSITION` | El cambio de estado no está permitido o la cita cambió mientras tanto |
| `TOO_EARLY` | Marcar `NO_SHOW` antes de la hora de inicio |
