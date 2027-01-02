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
| 402 | Cambios con la prueba vencida o la suscripción terminada (`SUBSCRIPTION_ENDED`) ([solo lectura](../arquitectura/registro-de-clinicas.md#prueba-gratis)) | `{ "statusCode": 402, "code": "TRIAL_ENDED", "message": "…" }` |
| 403 | Clínica suspendida/cancelada, token de otra organización, usuario inactivo, rol insuficiente, límite del plan | `{ "message": "…" }` |
| 404 | Clínica no indicada o inexistente; recurso inexistente o dado de baja | `{ "message": "…" }` |
| 409 | CURP o cédula duplicada; usuario que ya es médico; conflictos de agenda (ver [Citas](#citas)) | `{ "message": "A patient with this CURP already exists" }` |
| 429 | Se pasó el límite de peticiones por minuto. Incluye `Retry-After` | `{ "statusCode": 429, "code": "RATE_LIMITED", "message": "Too many requests" }` |

Los mensajes de error de la API están en inglés y no son para el usuario final: el web los traduce.

Las respuestas llevan `RateLimit-Limit`, `RateLimit-Remaining` y `RateLimit-Reset`. Los límites
están en [límites de uso](../arquitectura/limites-de-uso.md).

## `GET /health`

Pública y sin límite de uso. Consulta la base (a lo más una vez cada 2 segundos): responde `{ "status": "ok" }`, o
503 `DATABASE_UNAVAILABLE` si no contesta en 2 segundos.

## `GET /me`

Usuario y clínica de la sesión.

```json
{
  "user":   { "id": "…", "email": "ana@clinica.mx", "firstName": "Ana", "lastName": "Pérez", "role": "CLINIC_ADMIN", "providerId": null, "isDentist": false },
  "tenant": { "slug": "clinicaabc", "name": "Clínica ABC", "status": "ACTIVE", "plan": "STARTER", "timezone": "America/Mexico_City", "trial": null, "paidPeriod": null, "readOnly": false }
}
```

`trial` es `{ "endsOn": "2027-01-05", "daysLeft": 14 }` durante la prueba (0 = termina hoy, negativo = venció) y
`null` si no aplica. `paidPeriod` es `{ paidUntil, daysLeft, graceEndsOn }` si la clínica paga por fuera y tiene fecha. `readOnly` es `true` con la prueba vencida o la suscripción terminada.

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

### `PATCH /clinic/settings`

Solo `CLINIC_ADMIN`. Cuerpo: `timezone`, una de
[`CLINIC_TIME_ZONES`](../../packages/@medicalos/types/src/time-zones.ts). 409 `HAS_APPOINTMENTS` si se
cambia cuando ya hay citas. Auditado (`clinic.settings.update`).

### `GET /clinic/reminders`, `PATCH /clinic/reminders`

Solo `CLINIC_ADMIN`. [Recordatorios de citas](../arquitectura/recordatorios.md) por correo. `PATCH` recibe `enabled` y
`hoursBefore` (24 o 48); 409 `EMAIL_NOT_CONFIGURED` si se activan y el servidor no puede enviar correos. Auditado
(`clinic.reminders.update`).

```json
{ "enabled": true, "hoursBefore": 24, "available": true }
```

### `/clinic/logo`
Logotipo de los documentos impresos. Solo Administrador. Se sube como la [fotografía](#archivos-patientsidfiles-y-patientsidphoto)
y da los mismos errores.

| Endpoint | Cuerpo | Auditoría |
|---|---|---|
| `GET /clinic/logo` | — `{ logoUrl, available }`. `available` es `false` sin almacenamiento configurado | — |
| `POST /clinic/logo/uploads` | `contentType`, `size`. Responde `{ uploadId, url }` | — |
| `PUT /clinic/logo` | `uploadId` (imagen, hasta 2 MB) | `clinic.logo.set` |
| `DELETE /clinic/logo` | — | `clinic.logo.remove` |

Cambiarlo o quitarlo no afecta a los documentos ya emitidos.

### `GET /clinic/onboarding`

Solo `CLINIC_ADMIN`. Qué falta por configurar
([detalle](../arquitectura/registro-de-clinicas.md#configuración-inicial)).

```json
{
  "completed": false, "listHidden": false, "hasTeam": false,
  "steps": { "clinic": true, "provider": true, "schedule": false, "services": false, "privacy": false }
}
```

### `POST /clinic/onboarding/completion`, `POST /clinic/onboarding/hidden-list`

Solo `CLINIC_ADMIN`, sin cuerpo; responden 204. El primero cierra el asistente (terminado o para después);
el segundo oculta "Primeros pasos" del inicio.

## Pacientes

Validaciones en [`patient.ts`](../../packages/@medicalos/validations/src/patient.ts).

### Objeto `Patient`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `recordNumber` | int | Número de expediente, consecutivo por clínica. Lo asigna la base y no cambia |
| `firstName`, `lastName` | string | 1–100 caracteres, sin espacios a los lados |
| `dateOfBirth` | `AAAA-MM-DD` | Fecha real, desde 1900, no futura |
| `sex` | `MALE` \| `FEMALE` \| `OTHER` | |
| `curp` | string \| null | 18 caracteres, formato oficial, se guarda en mayúsculas |
| `phone` | string | Acepta espacios, guiones y `+52`; se guarda como 10 dígitos |
| `email` | string \| null | Se guarda en minúsculas |
| `consentGivenAt` | ISO 8601 \| null | Momento del consentimiento de privacidad |
| `remindersOptOutAt` | ISO 8601 \| null | Momento en que se opuso a recibir recordatorios y avisos (derecho de oposición) |
| `address` | string \| null | Hasta 300 caracteres |
| `occupation` | string \| null | Hasta 100 caracteres |
| `maritalStatus` | enum \| null | `SINGLE`, `MARRIED`, `COHABITING`, `DIVORCED`, `WIDOWED` |
| `emergencyContact` | objeto | `{ name, relationship, phone }`, cada uno string \| null. Para escribir se envían `emergencyContactName` (200), `emergencyContactRelationship` (50) y `emergencyContactPhone` (10 dígitos) |
| `allergyStatus` | `HAS` \| `NONE` \| `UNKNOWN` | Alerta para todo el personal: tiene alergias, las niega o no se ha preguntado. El detalle está en `/medical` |
| `tags` | `{ id, name, color }[]` | Etiquetas. Para escribir se envía `tagIds` (`PATCH`) |
| `createdAt`, `updatedAt` | ISO 8601 | |

En campos opcionales, `""` equivale a `null`.

### `GET /patients`

Lista paginada de pacientes activos, ordenada por apellido y nombre. Sin auditoría. Todos los roles.

| Query | Default | Notas |
|---|---|---|
| `q` | — | Hasta 100 caracteres. Ver búsqueda abajo |
| `sex` | — | `MALE`, `FEMALE` u `OTHER` |
| `tagId` | — | Pacientes con esa etiqueta |
| `registeredFrom`, `registeredTo` | — | `AAAA-MM-DD`, ambos días incluidos, en la zona horaria de la clínica |
| `page` | 1 | |
| `pageSize` | 20 | Máximo 100 |

Respuesta: `{ items, total, page, pageSize }`. Cada item es un **resumen sin CURP ni correo**:
`id`, `recordNumber`, `firstName`, `lastName`, `dateOfBirth`, `sex`, `phone`, `tags`, `createdAt`, más:

- `photoUrl`: enlace a la fotografía que dura 5 minutos; `null` si no tiene o no hay almacenamiento configurado.
- `status`: se calcula al consultar, no se guarda (`patientStatusOf` en
  [`patients.ts`](../../packages/@medicalos/types/src/patients.ts)). Cuenta como visita una cita completada o una
  consulta iniciada.
  - `ACTIVE`: su última visita fue hace menos de 12 meses, o ya vino antes y tiene una cita por venir.
  - `NEW`: todavía no viene, y se registró hace menos de 12 meses o tiene una cita por venir.
  - `INACTIVE`: los demás.

Al Contador, que no abre fichas, `tags` le llega vacío y `photoUrl` y `status` en `null`.

Búsqueda:

- Una palabra con `@` se busca en el correo, aunque esté incompleta; el contador debe escribirlo completo.
- Si `q` son cifras, también busca ese número de expediente; `#12` busca solo el expediente 12.
- Si `q` tiene forma de teléfono (`55 1234`, `+52 55-1234-5678`), busca esos dígitos dentro del
  teléfono (mínimo 3 dígitos; quita el `52` inicial si quedan 10).
- Si no, cada palabra (hasta 5) debe aparecer en el nombre completo sin acentos ni mayúsculas.
  Una palabra de 18 caracteres también se compara como CURP exacta.

### `GET /patients/:id`

Ficha completa. 404 si no existe o está dada de baja. Auditado (`patient.read`). Todos los roles
salvo Contador (403). Trae `hasPhoto` y `photoUrl`, un enlace a la fotografía que dura 5 minutos (`null` si no tiene o no
hay almacenamiento configurado).

### `POST /patients`

Cuerpo: todos los campos editables más `"privacyConsent": true` (obligatorio, LFPDPPP). No acepta
campos desconocidos. Responde el `Patient` creado. Auditado (`patient.create`). Todos los roles
salvo Contador.

Acepta `remindersOptOut` (boolean, opcional): `true` guarda la oposición con la fecha actual.

Errores propios: 409 con `code`:

- `CURP_TAKEN`: la CURP ya existe.
- `POSSIBLE_DUPLICATE`: hay pacientes activos que coinciden en al menos dos de nombre completo, fecha de
  nacimiento y teléfono. `patients` trae hasta 5 resúmenes. Si no son la misma persona, se repite la petición
  con sus ids en `ignoreDuplicates` (hasta 50).

### `PATCH /patients/:id`

Cuerpo: uno o más campos editables (sin `privacyConsent`). Responde el `Patient` actualizado.
Auditado (`patient.update`, con los nombres de los campos enviados). Todos los roles salvo Contador.
`remindersOptOut: true` conserva la fecha original si ya se había opuesto; `false` la borra.
`tagIds` (hasta 20) reemplaza las etiquetas del paciente; 409 `TAG_NOT_FOUND` si alguna ya no existe.
409 `CURP_TAKEN` si la CURP es de otro paciente.

### `DELETE /patients/:id`

Solo `CLINIC_ADMIN`. Baja lógica (`deleted_at`); el registro se conserva. Responde `{ "id": "…" }`.
Auditado (`patient.delete`).

### Información médica: `/patients/:id/medical`

Antecedentes, alergias y medicamentos actuales de la ficha. Solo `CLINIC_ADMIN`, `DOCTOR` y `NURSE`
(`MEDICAL_INFO_ROLES`). Validaciones en
[`medical-history.ts`](../../packages/@medicalos/validations/src/medical-history.ts). Todas las rutas
responden el `MedicalRecord` completo y 404 si el paciente no existe o está dado de baja:

```jsonc
{
  "history": { "bloodType": "O_POS", "noKnownAllergies": false, "familyHistory": "…", "updatedAt": "…", "updatedBy": { "firstName": "…", "lastName": "…" } } | null,
  "allergyStatus": "HAS", "medicationStatus": "UNKNOWN",
  "allergies": [{ "id": "…", "substance": "Penicilina", "category": "MEDICATION", "reaction": "…", "severity": "SEVERE", "createdAt": "…", "createdBy": { … } }],
  "medications": [{ "id": "…", "name": "Metformina", "dosage": "850 mg c/12 h", "createdAt": "…", "createdBy": { … } }]
}
```

| Ruta | Cuerpo | Auditoría |
|---|---|---|
| `GET /patients/:id/medical` | — | `patient.medical.read` |
| `PATCH /patients/:id/medical/history` | Uno o más de: `bloodType`, `noKnownAllergies`, `noCurrentMedications`, `familyHistory`, `chronicConditions`, `surgicalHistory`, `otherPathological`, `smoking`, `alcohol`, `nonPathological`, `menarcheAge` (6–25), `pregnancies`, `births`, `cesareans`, `abortions` (0–30), `gynecoObstetricNotes`, `notes`. Textos hasta 2000; `null` o `""` borra. 409 `HAS_ALLERGIES` / `HAS_MEDICATIONS` si se marca que los niega teniendo registros vigentes | `patient.medical.update` (campos enviados) |
| `POST /patients/:id/medical/allergies` | `substance` (200), `category` (`MEDICATION`, `FOOD`, `ENVIRONMENTAL`, `OTHER`), `reaction` (300, opcional), `severity` (`MILD`, `MODERATE`, `SEVERE`, opcional). Apaga `noKnownAllergies` | `patient.allergy.add` |
| `DELETE /patients/:id/medical/allergies/:allergyId` | — Marca `removed_at`; 404 si ya se quitó | `patient.allergy.remove` |
| `POST /patients/:id/medical/medications` | `name` (200), `dosage` (200, opcional). Apaga `noCurrentMedications` | `patient.medication.add` |
| `DELETE /patients/:id/medical/medications/:medicationId` | — Marca `removed_at`; 404 si ya se quitó | `patient.medication.remove` |

### `GET /patients/:id/changes`

Historial de cambios de la ficha. Mismos roles que la información médica. Auditado
(`patient.changes.read`). Los 100 más recientes de cada lista:

```jsonc
{
  // De la bitácora: quién, cuándo y qué campos (sin valores). No incluye lecturas
  "changes": [{ "id": "…", "at": "…", "by": { "firstName": "…", "lastName": "…" } | null, "action": "patient.update", "fields": ["phone"] }],
  // Versiones de los antecedentes, con lo que decían
  "historyVersions": [{ "id": "…", "at": "…", "by": { … } | null, "initial": false,
    "changes": [{ "field": "chronicConditions", "before": "Asma", "after": "Asma leve" }] }]
}
```

### `GET /patients/:id/payments`

Todos los pagos y reembolsos del paciente, del más reciente al más antiguo, y sus totales. Admin, Recepción y
Contador (`BILLING_READ_ROLES`). Auditado (`patient.payments.read`).

```json
{
  "totals": { "billed": "800.00", "paid": "400.00", "balance": "400.00" },
  "payments": [{ "id": "…", "folio": 2, "refundOfId": "…", "amount": "100.00", "method": "CASH", "notes": "…",
    "createdAt": "…", "createdBy": { "firstName": "…", "lastName": "…" }, "charge": { "id": "…", "folio": 1, "concept": "Consulta" } }]
}
```

### Etiquetas: `/patient-tags`

Catálogo de la clínica para organizar pacientes. No son información médica: las ve todo el que abre fichas.

| Ruta | Cuerpo | Roles | Auditoría |
|---|---|---|---|
| `GET /patient-tags` | — `{ id, name, color, patients }[]`, con los pacientes activos que la tienen | Todos salvo Contador | — |
| `POST /patient-tags` | `name` (40) y `color` (`GRAY` si no se envía) | Admin | `patient-tag.create` |
| `PATCH /patient-tags/:id` | `name`, `color` o los dos | Admin | `patient-tag.update` |
| `DELETE /patient-tags/:id` | — La quita de todos los pacientes | Admin | `patient-tag.delete` |

`color` es uno de `GRAY`, `BLUE`, `TEAL`, `GREEN`, `YELLOW`, `ORANGE`, `RED`, `PINK`, `PURPLE`.
409 `NAME_TAKEN` si el nombre ya existe (sin distinguir mayúsculas); 404 si la etiqueta ya no existe.

### Archivos: `/patients/:id/files` y `/patients/:id/photo`

Fotografía y adjuntos de la ficha. Todos los roles salvo Contador; los tipos `STUDY`, `XRAY`, `PHOTO`, `CLINICAL` y
`CONSENT` solo los ven `MEDICAL_INFO_ROLES`, y los de una consulta confidencial, solo quien puede leerla. Cómo funciona: [archivos](../arquitectura/archivos.md).

| Ruta | Cuerpo | Auditoría |
|---|---|---|
| `POST /patients/:id/uploads` | `contentType` (`application/pdf`, `image/jpeg`, `image/png`, `image/webp`), `size` (bytes, hasta 20 MB). Responde `{ uploadId, url }`: el archivo se sube a `url` con `PUT` y ese mismo `Content-Type` en los siguientes 15 minutos | — |
| `GET /patients/:id/files` | — Los que puede ver quien pregunta, sin los quitados, con `canRemove`, `tooth` y `encounter` (`{ id, date, specialty }` o `null`) | `patient.files.read` |
| `POST /patients/:id/files` | `uploadId`, `category` (`STUDY`, `XRAY`, `PHOTO`, `CLINICAL`, `CONSENT`, `IDENTIFICATION`, `INSURANCE`, `OTHER`), `name` (150). Opcionales: `encounterId` (solo tipos clínicos) y `tooth` (FDI, solo en consulta dental). 403 si no puede leer la consulta. Responde `{ id, visible }`; `visible: false` si quien lo subió no puede verlo | `patient.file.add` |
| `PATCH /patients/:id/files/:fileId` | `encounterId` (`null` lo saca de la consulta) y `tooth`. 403 si no puede leer la consulta de donde sale o a la que va; 409 `SIGNED_CONSENT` si es la versión firmada de un consentimiento y `STUDY_RESULT` si es el resultado de una orden | `patient.file.place` |
| `DELETE /patients/:id/files/:fileId` | — Marca `removed_at`. Solo quien lo subió o el administrador (403) | `patient.file.remove` |
| `PUT /patients/:id/photo` | `uploadId` (imagen, hasta 2 MB). Reemplaza y borra la anterior | `patient.photo.set` |
| `DELETE /patients/:id/photo` | — | `patient.photo.remove` |
| `GET /patient-files/:id/link?download=0\|1` | — `{ id, url }`: enlace de 5 minutos para abrirlo o descargarlo. 404 si no puede verlo; los quitados y los de pacientes dados de baja, solo el administrador | `patient-file.read` |

409 con `code`: `UPLOAD_NOT_FOUND` (no se subió o ya se usó), `FILE_TYPE_NOT_ALLOWED` (el contenido no es de un formato
aceptado), `FILE_TOO_LARGE`, `NOT_CLINICAL` (los administrativos no van en una consulta), `NOT_DENTAL`. 503 `STORAGE_DISABLED` si faltan las variables `S3_*`.

### `GET /patients/:id/export`

Solo `CLINIC_ADMIN`. Copia de los datos personales para atender el derecho de acceso; incluye
pacientes dados de baja (`deletedAt`). Incluye `medical` (el `MedicalRecord`, con las alergias y
medicamentos quitados y su `removedAt`), `historyVersions` (como en `/changes`, sin límite), `files` (los datos de los
adjuntos, también los quitados; se abren con `/patient-files/:id/link`), `confidentialFiles` (cuántos más hay en consultas que no puede leer), el `photoUrl` del paciente y `encounters` (las confidenciales que el administrador no puede
leer van con `detail: null`). Auditado (`patient.export`). 404 si no existe.

```json
{
  "generatedAt": "2026-12-08T22:00:00.000Z",
  "clinic": { "name": "Clínica ABC", "legalName": "Clínica ABC S.C." },
  "patient": { "id": "…", "firstName": "Ana", "…": "…", "remindersOptOutAt": null, "deletedAt": null },
  "appointments": [{ "startsAt": "…", "endsAt": "…", "status": "COMPLETED", "reason": "…",
    "cancelledAt": null, "cancellationReason": null,
    "provider": { "firstName": "…", "lastName": "…", "specialty": "…" } }],
  "arcoRequests": [{ "type": "ACCESS", "status": "COMPLETED", "receivedOn": "2026-12-08", "resolvedAt": "…" }]
}
```

## Solicitudes ARCO

Solo `CLINIC_ADMIN`. Validaciones en [`arco.ts`](../../packages/@medicalos/validations/src/arco.ts).

### Objeto `ArcoRequest`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `type` | `ACCESS` \| `RECTIFICATION` \| `CANCELLATION` \| `OPPOSITION` \| `CONSENT_REVOCATION` | |
| `status` | `PENDING` \| `COMPLETED` \| `DENIED` | |
| `receivedOn` | `AAAA-MM-DD` | Día en que llegó, en la zona de la clínica |
| `dueOn` | `AAAA-MM-DD` | 20 días hábiles después de `receivedOn` (sin fines de semana ni feriados de la LFT) |
| `description` | string | 1–2000 caracteres |
| `response` | string \| null | Respuesta dada al titular, al resolver |
| `resolvedAt` | ISO 8601 \| null | |
| `createdAt` | ISO 8601 | |
| `patient` | `{ id, firstName, lastName, deleted }` | `deleted` si el paciente está dado de baja |
| `createdBy`, `resolvedBy` | `{ id, firstName, lastName }` (`resolvedBy` puede ser null) | |

### `GET /arco-requests?status=…&patientId=…`

Pendientes primero y por fecha límite; hasta 200. Sin auditoría.

### `GET /arco-requests/:id`

404 si no existe. Auditado (`arco_request.read`).

### `POST /arco-requests`

Cuerpo: `patientId`, `type`, `receivedOn`, `description`. 400 si `receivedOn` es posterior a hoy en
la zona de la clínica; 404 si el paciente no existe (se aceptan dados de baja). Auditado
(`arco_request.create`).

### `PATCH /arco-requests/:id/resolution`

Cuerpo: `status` (`COMPLETED` o `DENIED`) y `response` (1–2000). Solo resuelve si sigue `PENDING`;
si no, 409 `ALREADY_RESOLVED`. Auditado (`arco_request.resolve`).

## Usuarios

Validaciones en [`user.ts`](../../packages/@medicalos/validations/src/user.ts). Todo es solo para
`CLINIC_ADMIN`. Ver el flujo de invitación en [autenticación](../arquitectura/autenticacion-y-permisos.md#invitar-al-personal).

### Objeto `StaffUser`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `firstName`, `lastName` | string | 1–100 caracteres |
| `email` | string | En minúsculas; no se edita |
| `role` | enum | `CLINIC_ADMIN`, `DOCTOR`, `RECEPTIONIST`, `ASSISTANT`, `NURSE`, `ACCOUNTANT` |
| `isActive` | boolean | |
| `status` | enum | `ACTIVE` (ya entró), `INVITED` (invitación pendiente), `INACTIVE` |
| `invitedAt` | ISO 8601 \| null | Último envío de la invitación |
| `providerId` | uuid \| null | Perfil de médico, si lo tiene |

### `GET /users`, `GET /users/:id`

Todo el personal (activos e invitados primero, luego desactivados; por apellido) o una persona. La
lista también la usa el alta de médicos.

### `POST /users`

Invita a una persona: `firstName`, `lastName`, `email` y `role`. Manda la invitación de Clerk y
responde la persona con `status: "INVITED"`. Auditado (`user.invite`). Errores: 409 `EMAIL_TAKEN`
(ya está en la clínica), `ALREADY_MEMBER` o `INVITATION_PENDING` (lo dice Clerk); 400 en `email` si
Clerk rechaza el correo; 502 si Clerk no responde.

### `PATCH /users/:id`

Uno o más de `firstName`, `lastName`, `role` e `isActive`. Auditado (`user.update`). Errores 409:
`SELF_CHANGE` (cambiar el propio rol o desactivarse), `LAST_ADMIN` (la clínica se quedaría sin
administradores activos), `HAS_PROVIDER_PROFILE` (tiene perfil de médico y el rol nuevo no da
consulta) y `PENDING_INVITATION` (`isActive` en una invitación pendiente).

### `POST /users/:id/invitation` y `DELETE /users/:id/invitation`

Reenviar (revoca la anterior y manda otra) o cancelar (revoca y borra a la persona; 204) una
invitación pendiente. Auditados (`user.invitation.resend`, `user.invitation.cancel`). 409
`NOT_PENDING` si ya la aceptó; cancelar da 409 `HAS_PROVIDER_PROFILE` si ya se le creó perfil de médico.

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

Médicos con usuario activo, ordenados por apellido. Cada uno es un `Provider` más `status`, que se calcula al consultar
(`providerStatusOf` en [`providers.ts`](../../packages/@medicalos/types/src/providers.ts)):

- `NO_SCHEDULE`: no tiene turnos en su horario semanal, así que no se le pueden agendar citas.
- `ABSENT`: tiene un bloqueo en curso en este momento.
- `ACTIVE`: los demás.

### `GET /providers/:id`

`Provider` más `schedule` (`[{ dayOfWeek, startTime, endTime, branchId, roomId }]`, 0 = domingo) y
`blocks` vigentes o futuros (`[{ id, startsAt, endsAt, reason }]`).

### `GET /providers/:id/availability?date=AAAA-MM-DD&duration=30&serviceId=…&branchId=…`

Espacios libres de un día. La duración sale de `serviceId` (servicio activo que ofrece el médico; si
no, 400 en `serviceId`), de `duration` o, sin ninguno, de la consulta estándar del médico; no se
aceptan ambos. `branchId` deja solo los turnos de esa sucursal. `excludeAppointmentId` cuenta como libre el espacio de
esa cita, para reprogramarla.

```json
{
  "providerId": "…", "date": "2026-12-14", "timeZone": "America/Mexico_City", "durationMinutes": 30,
  "schedule": [{ "startTime": "09:00", "endTime": "14:00", "branchId": "…", "roomId": "…" }],
  "blocks":   [],
  "slots":    [{ "startsAt": "2026-12-14T15:00:00.000Z", "endsAt": "2026-12-14T15:30:00.000Z", "branchId": "…", "roomId": "…" }]
}
```

Cada turno se divide en espacios de `durationMinutes` desde su inicio; se quitan los que ya
empezaron y los que tocan un bloqueo, una cita no cancelada del médico o una cita de otro médico en
el consultorio del turno. Cada espacio lleva la sucursal y el consultorio de su turno.

### `GET /providers/availability?from=&to=`

Disponibilidad de todos los médicos activos para cada día del rango (hasta 7 días): un arreglo con la
respuesta de `GET /providers/:id/availability`, ordenado por médico (como `GET /providers`) y luego por
fecha. Filtros opcionales: `providerId` (404 si no existe o está inactivo) y `branchId`. La usa el
calendario para no hacer una petición por médico y día.

### `POST /providers`

Solo `CLINIC_ADMIN`. Cuerpo: `userId` (usuario activo con rol `DOCTOR` o `CLINIC_ADMIN`),
`specialty`, `licenseNumber`, `defaultDuration`. Auditado (`provider.create`). Errores: 400 si el
rol no puede ser médico, 403 `PLAN_LIMIT` si se alcanzó `maxDoctors` del plan, 404 si el usuario no existe o está
inactivo, 409 si ya es médico o la cédula está registrada.

### `PATCH /providers/:id`

Solo `CLINIC_ADMIN`. Uno o más de `specialty`, `licenseNumber`, `defaultDuration`. Auditado
(`provider.update`).

### `PUT /providers/:id/schedule`

Administración, Recepción o el propio médico. Cuerpo: `{ "intervals": [{ "dayOfWeek": 1,
"startTime": "09:00", "endTime": "14:00", "branchId": "…", "roomId": "…" }] }`, hasta 50.
`branchId` es obligatorio; `roomId` es opcional y debe ser de esa sucursal. **Reemplaza** el horario
completo; sin empalmes el mismo día. Responde los turnos guardados. Auditado
(`provider.schedule.update`).

- 400 con `errors[].path` `intervals.N.branchId` o `intervals.N.roomId` si la sucursal o el
  consultorio no existe, está inactivo o no corresponde.
- 409 `ROOM_TAKEN` si otro médico ocupa ese consultorio el mismo día a horas encimadas. Incluye
  `conflicts: [{ index, providerId, startTime, endTime }]` (`index` es la posición en `intervals`;
  vacío si el choque lo detectó la base porque dos personas guardaron a la vez).

### `POST /providers/:id/blocks`

Mismos roles. Cuerpo: `startsAt` y `endsAt` en hora local (`AAAA-MM-DDTHH:mm`, fin posterior al
inicio, hasta un año) y `reason` opcional (200 caracteres). Responde el bloqueo. Auditado
(`schedule_block.create`).

### `DELETE /providers/:id/blocks/:blockId`

Mismos roles. Responde `{ "id": "…" }`. Auditado (`schedule_block.delete`).

## Sucursales y consultorios

Validaciones en [`branch.ts`](../../packages/@medicalos/validations/src/branch.ts). Consultar exige un
rol de agenda; crear y editar, `CLINIC_ADMIN`. No hay borrado: se desactiva con `isActive: false`.

### Objeto `Branch`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `name` | string | 1–100 caracteres, único sin distinguir mayúsculas |
| `address` | string \| null | Hasta 300 caracteres |
| `phone` | string \| null | 10 dígitos |
| `isActive` | boolean | |
| `rooms` | arreglo | `[{ id, name, isActive }]`, por nombre; `name` de 1–60, único en la sucursal |

### `GET /branches`

Todas las sucursales con sus consultorios, activas primero y por nombre.

### `POST /branches`

Cuerpo: `name`, `address` y `phone` opcionales. Responde la sucursal. Auditado (`branch.create`).
403 `PLAN_LIMIT` si ya se tienen las sucursales activas que permite el plan (`maxBranches`).

### `PATCH /branches/:id`

Uno o más de `name`, `address`, `phone`, `isActive`. Auditado (`branch.update`).

- Reactivar revisa el límite del plan (403 `PLAN_LIMIT`).
- Desactivar: 409 `LAST_BRANCH` si es la única activa; 409 `IN_USE` si tiene turnos activos o citas
  próximas no canceladas (responde también `schedules` y `appointments` con cuántos son).

### `POST /branches/:id/rooms`

Cuerpo: `name`. Responde `{ id, name, isActive }`. Auditado (`room.create`). 404 si la sucursal no
existe.

### `PATCH /branches/:id/rooms/:roomId`

Uno o ambos de `name`, `isActive`. Auditado (`room.update`). 404 si el consultorio no es de esa
sucursal; desactivar responde 409 `IN_USE` como la sucursal.

Nombres repetidos responden 409 `NAME_TAKEN`.

## Servicios

Validaciones en [`service.ts`](../../packages/@medicalos/validations/src/service.ts). Consultar está
abierto a todos los roles; crear y editar, `CLINIC_ADMIN`. No hay borrado: se desactiva con
`isActive: false`.

### Objeto `Service`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `name` | string | 1–100 caracteres, único sin distinguir mayúsculas |
| `description` | string \| null | Hasta 300 caracteres |
| `durationMinutes` | número | De 5 en 5, de 5 a 240 |
| `price` | string | Pesos con 2 decimales (`"600.00"`); al enviar se acepta número o texto como `"$1,250.50"` |
| `isActive` | boolean | |
| `providerIds` | uuid[] | Médicos que lo ofrecen |

### `GET /services`

Todo el catálogo, activos primero y por nombre.

### `POST /services`

Cuerpo: `name`, `description` opcional, `durationMinutes`, `price` y `providerIds` (opcional, vacío
por omisión). Auditado (`service.create`). 400 en `providerIds` si un médico no existe; 409
`NAME_TAKEN` si el nombre se repite.

### `PATCH /services/:id`

Uno o más de los campos anteriores e `isActive`. `providerIds` **reemplaza** la lista completa.
Auditado (`service.update`). Las citas ya agendadas no cambian.

## Citas

Validaciones en [`appointment.ts`](../../packages/@medicalos/validations/src/appointment.ts); estados
y transiciones en [`appointments.ts`](../../packages/@medicalos/types/src/appointments.ts). Todos los
endpoints de `/appointments` exigen un rol de agenda (todos salvo Contador).

### Objeto `Appointment`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `startsAt`, `endsAt` | ISO 8601 UTC | |
| `status` | enum | `PENDING`, `CONFIRMED`, `WAITING` (en espera), `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `NO_SHOW` |
| `reason` | string \| null | Motivo de la consulta, hasta 500 caracteres |
| `arrivedAt` | ISO 8601 \| null | Hora en que se registró la llegada (`WAITING`) |
| `cancelledAt`, `cancellationReason` | ISO 8601 \| null, string \| null | Solo si se canceló |
| `createdAt` | ISO 8601 UTC | |
| `provider` | objeto | `id`, `firstName`, `lastName`, `specialty` |
| `patient` | objeto | `id`, `firstName`, `lastName`, `phone` |
| `branch` | objeto | `id`, `name` |
| `room` | objeto \| null | `id`, `name`; `null` si el turno no tiene consultorio |
| `service` | objeto \| null | `id`, `name`, `price` (precio actual del catálogo); `null` si se agendó sin servicio |
| `encounter` | objeto \| null | `id`, `status` de su consulta, si ya se abrió |

### `GET /appointments?from=…&to=…&providerId=…&patientId=…&branchId=…`

Sin `patientId`, `from` y `to` (ISO 8601 con zona) son obligatorios, el rango es menor a 42 días y
la respuesta va en orden cronológico; incluye las canceladas. Con `patientId` el rango es opcional y
se responden las 100 más recientes primero. `providerId` filtra por médico y `branchId` por
sucursal.

### `GET /appointments/days?from=…&to=…&providerId=…&branchId=…`

Cuántas citas hay cada día, con los mismos filtros y límites que la lista y sin contar las canceladas:
`[{ "date": "2026-12-14", "count": 3 }]`. Solo vienen los días con citas, en hora local de la clínica. Por
ahora ninguna pantalla la usa.

### `GET /appointments/:id`

Una cita, con `reminderSentAt`: cuándo se le recordó al paciente el horario actual, o `null`. Auditado
(`appointment.read`).

### `POST /appointments`

Cuerpo: `providerId`, `patientId`, `startsAt` (ISO 8601 con zona), `serviceId` o `durationMinutes`
opcionales (no ambos; sin ninguno, la duración del médico) y `reason` opcional. El servicio debe estar
activo y ofrecerlo el médico (si no, 400 en `serviceId`). Responde la cita en `PENDING`. Auditado
(`appointment.create`). 404 si el médico no existe o el paciente no existe o está dado de baja.
La sucursal y el consultorio se toman del turno del médico en el que cae la cita.

### `PATCH /appointments/:id`

Edita o reprograma. Cuerpo: solo lo que cambia de `providerId`, `startsAt`, `serviceId` (`null` quita el servicio) y
`reason`. Solo en `PENDING` o `CONFIRMED` y sin consulta abierta; si no, 409 `INVALID_TRANSITION`. Aplica los mismos
conflictos que agendar. Un `startsAt` nuevo regresa la cita a `PENDING`. La duración se conserva, salvo que cambie el
médico o el servicio. El cobro de la cita, si ya existe, no cambia. Responde la cita. Auditado (`appointment.update`).

### `PATCH /appointments/:id/status`

Cuerpo: `status` (cualquiera salvo `PENDING`) y `cancellationReason` opcional (solo con
`CANCELLED`, hasta 500 caracteres). Responde la cita. Auditado (`appointment.status.update`).

### Conflictos (409)

Responden `{ "code": "…", "message": "…" }` para que la interfaz muestre su propio mensaje:

| `code` | Cuándo |
|---|---|
| `IN_PAST` | Agendar o reprogramar en un horario que ya empezó |
| `OUTSIDE_SCHEDULE` | La cita no cabe completa en un turno del médico ese día |
| `BLOCKED` | Se encima con un bloqueo de agenda |
| `SLOT_TAKEN` | Se encima con otra cita no cancelada del médico (también si dos personas agendan a la vez) |
| `ROOM_TAKEN` | El consultorio del turno ya está ocupado a esa hora (por una cita o, en el horario, por el turno de otro médico) |
| `NAME_TAKEN`, `LAST_BRANCH`, `IN_USE` | Ver [sucursales y consultorios](#sucursales-y-consultorios) |
| `INVALID_TRANSITION` | El cambio de estado o la edición no están permitidos, o la cita cambió mientras tanto |
| `TOO_EARLY` | Marcar `NO_SHOW` antes de la hora de inicio, o `WAITING` antes del día de la cita |
| `ALREADY_RESOLVED` | Resolver una solicitud ARCO que ya no está pendiente |

## Consultas

Validaciones en [`encounter.ts`](../../packages/@medicalos/validations/src/encounter.ts); quién lee y edita
qué, en [permisos](../arquitectura/autenticacion-y-permisos.md#consultas). Todos responden la consulta
completa, salvo la lista y la evolución.

| Endpoint | Cuerpo | Auditoría |
|---|---|---|
| `GET /patients/:id/encounters` | — Las 100 más recientes, resumidas; las que no puede leer, con `access: "NONE"` y sin contenido | `patient.encounters.read` |
| `GET /patients/:id/evolution` | — Lo medido en sus consultas, de lo más antiguo a lo más reciente: `vitals` (cada toma) y `forms` (números y escalas del formulario, por especialidad y clave, con la etiqueta de la versión más nueva). Hasta 500 tomas y 500 formularios, los más recientes. Sin las consultas confidenciales que no puede leer; `forms` va vacío para Enfermería | `patient.evolution.read` |
| `POST /encounters` | `appointmentId` o `patientId` (sin cita). Devuelve la que ya exista. El médico la inicia y la cita pasa a `IN_PROGRESS`; Enfermería solo la abre | `encounter.open` |
| `GET /encounters/frequent-diagnoses` | — `description` y `cie10Code` de las consultas que firmó quien pregunta, los más usados primero; sin repetir por acentos o mayúsculas. Hasta 200, de los últimos 1,000 | — |
| `GET /encounters/:id` | — `note` y `form` son `null` para Enfermería | `encounter.read` |
| `PATCH /encounters/:id` | `reason` (500), `currentIllness`, `physicalExam`, `plan` (5000), `prognosis` (1000), `diagnoses` (reemplaza la lista: `description`, `cie10Code` opcional, `isPrimary`), `form` (solo las claves que cambiaron; vacío o `null` borra) | `encounter.update` |
| `POST /encounters/:id/signature` | — Exige motivo, padecimiento, plan y un diagnóstico. Completa la cita si estaba en consulta | `encounter.sign` |
| `POST /encounters/:id/cancellation` | — Solo un borrador y solo quien lo atiende; no se puede deshacer. Deshace lo que registró en el odontograma y regresa la cita a `WAITING`, o a `PENDING` si no tiene hora de llegada | `encounter.cancel` |
| `POST /encounters/:id/vital-signs` | `weightKg`, `heightCm`, `systolic` y `diastolic` (juntas), `heartRate`, `respiratoryRate`, `temperatureC`, `spo2`, `glucose`; al menos uno | `encounter.vitals.add` |
| `DELETE /encounters/:id/vital-signs/:vitalSignsId` | — Antes de firmar | `encounter.vitals.remove` |
| `POST /encounters/:id/addenda` | `reason` (300), `content` (5000). Solo firmadas | `encounter.addendum.add` |
| `GET /patients/:id/dental-chart` | — Odontograma con su historia, lo más reciente primero; lo vigente tiene `closedAt: null` | `patient.dental.read` |
| `POST /encounters/:id/dental-chart` | `teeth` (FDI, hasta 32), `condition`, `status`, `surfaces` (solo caries, obturación y sellador), `note` (300). Cierra lo que reemplaza | `encounter.dental.add` |
| `DELETE /encounters/:id/dental-chart/:entryId` | — Quita algo de esta consulta y devuelve lo que había reemplazado | `encounter.dental.remove` |
| `POST /encounters/:id/dental-chart/:entryId/closure` | — Ya no aplica, sin reemplazo | `encounter.dental.close` |
| `DELETE /encounters/:id/dental-chart/:entryId/closure` | — Deshace ese cierre, en la misma consulta | `encounter.dental.reopen` |

`dentalChart` es `{ entries, closed }` en una consulta de especialidad dental que se puede leer y `null` en las demás. En
borrador es el estado actual; firmada, el de ese día. `closed` es lo que dejó de aplicar en esa consulta. Solo lo cambia
quien atiende y antes de firmar. Errores 409 propios: `TOOTH_STATE` (con `teeth`), `ALREADY_RECORDED`, `LATER_CHANGES`,
`OTHER_ENCOUNTER` y `NOT_DENTAL`.

`previous` es la última consulta firmada antes en el mismo apartado (`id`, `date`, `provider`), o `null`. Solo viene
mientras quien pregunta edita la consulta, y sin su contenido: se lee con `GET /encounters/:id`.

`form` es el formulario de la especialidad, `{ version, definition, data }`, o `null` si no tiene. `definition` trae las
secciones y campos de la versión con que se abrió la consulta
([`form.ts`](../../packages/@medicalos/validations/src/form.ts)) y `data`, las respuestas por clave. Un valor inválido
o una clave que no es de esa versión da 400 con `path: "form.<clave>"`. Todos los campos son opcionales.

`status` es `DRAFT`, `SIGNED` o `CANCELLED`, con su fecha en `cancelledAt`. Las canceladas no salen en el historial, la
evolución, los resúmenes ni los reportes; se leen con `GET /encounters/:id` y van, marcadas, en la copia de datos (ARCO).

Errores con `code`: 409 `APPOINTMENT_CLOSED`, `SIGNED`, `NOT_SIGNED`, `INCOMPLETE` (con `missing`), `ENCOUNTER_CANCELLED`
(cualquier cambio a una cancelada, también sus archivos y documentos) y `HAS_DOCUMENTS` (cancelar con documentos vigentes); 403
`NO_PROVIDER_PROFILE`, `NOT_YOUR_ENCOUNTER`, `CONFIDENTIAL`.

### Plantillas de nota

De quien pregunta, que debe tener perfil de médico; nadie más las ve.

| Endpoint | Cuerpo | Auditoría |
|---|---|---|
| `GET /note-templates` | — Por nombre | — |
| `POST /note-templates` | `name` (60) y al menos uno de `currentIllness`, `physicalExam`, `plan` (5000), `prognosis` (1000) | `note-template.create` |
| `PUT /note-templates/:id` | Igual; reemplaza todo: lo que no se envía queda vacío | `note-template.update` |
| `DELETE /note-templates/:id` | — | `note-template.delete` |

Errores 409: `NAME_TAKEN` (sin distinguir mayúsculas) y `TEMPLATE_LIMIT` (50 por persona); 403 `NO_PROVIDER_PROFILE`.

### Documentos

| Endpoint | Cuerpo | Auditoría |
|---|---|---|
| `GET /patients/:id/documents` | — Los 100 más recientes, sin los de consultas que no puede leer | `patient.documents.read` |
| `GET /encounters/:id/documents` | — Los de una consulta | `encounter.documents.read` |
| `GET /encounters/:id/sheet` | `?branchId` opcional. — La consulta firmada (como `GET /encounters/:id`) con su `letterhead`, para imprimirla. No se guarda ni lleva folio | `encounter.sheet.read` |
| `GET /encounters/:id/summary-source` | — De dónde sale el borrador de un resumen: `total` y las 20 consultas más recientes del mismo apartado (esta y las firmadas), con `note`, recetas y órdenes vigentes (`documents`) y el nombre de sus resultados (`studies`). Solo quien la atiende | `encounter.summary.read` |
| `POST /encounters/:id/documents` | `type`, `content` y `branchId` opcional (domicilio impreso; sin él, el de la consulta o el de la única sucursal) | `document.issue` |
| `GET /documents/:id` | — Con `content` y `letterhead`; `letterhead.logoUrl` es un enlace temporal al logotipo con que se emitió, o `null` | `document.read` |
| `POST /documents/:id/cancellation` | `reason` (300) | `document.cancel` |
| `PUT /documents/:id/signed-file` | `fileId`: el consentimiento ya firmado, subido antes con `POST /patients/:id/files` y categoría `CONSENT`. Debe ser del mismo paciente y de esa consulta o solo de la ficha; pasa a la consulta. Si ya había otro, lo sustituye | `document.signed-file.set` |
| `GET /study-orders/pending` | `?patientId` opcional. — Órdenes propias con algún estudio sin resultado, las más antiguas primero (hasta 100): `folio`, `issuedAt`, `patient`, `encounterId` y `missing` | — |
| `POST /documents/:id/results` | `fileId` e `items`: los estudios de la orden que trae, por su lugar desde 0. El archivo se sube antes, de categoría `STUDY` o `XRAY`, y debe ser del mismo paciente, de la ficha o de una consulta del mismo apartado; el de la ficha pasa a la consulta. Repetirlo corrige `items` | `document.result.add` |
| `DELETE /documents/:id/results/:fileId` | — Lo desliga; el archivo se queda en su consulta | `document.result.remove` |
| `PUT /documents/:id/closure` | `reason` (300): ya no se espera lo que falta. La orden sigue siendo válida | `document.studies.close` |
| `DELETE /documents/:id/closure` | — Lo vuelve a esperar | `document.studies.reopen` |
| `GET /consent-templates` | — Textos de consentimiento de la clínica, por título | — |
| `POST /consent-templates` | `title` (120), `procedure` (2000), `risks` (5000), `benefits` (3000), `alternatives` (3000, opcional) y `authorization` (2000) | `consent-template.create` |
| `PUT /consent-templates/:id` | Igual; reemplaza el texto completo | `consent-template.update` |
| `DELETE /consent-templates/:id` | — No afecta a los emitidos | `consent-template.delete` |

`content` según `type`: `PRESCRIPTION` (`items`: `name`, `presentation`, `dose`, `route`, `frequency`,
`duration`; `notes`), `STUDY_ORDER` (`items`: `name`, `notes`; `notes`), `REST_NOTE` (`startDate`, `days`,
`body`), `CONSENT` (los campos de `/consent-templates` y `representative`: `name` y `relationship` de quien firma por el
paciente, o `null`), `SUMMARY` (`currentIllness`, `evolution`, `studies`, `diagnoses`, `treatment`, `prognosis` y, opcional,
`background`), e `INSTRUCTIONS`, `CERTIFICATE` y `ATTENDANCE` (`body`).

En un consentimiento, `title` es su título y `signature` dice si ya tiene el archivo firmado (`PENDING` o `SIGNED`; `null`
si se canceló). En los demás tipos ambos son `null`. `GET /documents/:id` agrega `signedFile` y `canSetSignedFile`.

En una orden de estudios vigente, `studies` dice cuántos se pidieron (`total`), cuántos siguen sin resultado (`missing`) y si
ya no se esperan (`closed`). `GET /documents/:id` agrega `followUp`: `results`, `closure`, `candidates` (archivos ya subidos
que se pueden ligar) y `canEdit`. Cancelar la orden suelta sus resultados.

Errores: 409 `BRANCH_REQUIRED`, `NOT_SIGNED` (la hoja de una consulta sin firmar), `ALREADY_CANCELLED`, `NOT_CONSENT`, `FILE_NOT_AVAILABLE`,
`NOT_STUDY_ORDER`, `UNKNOWN_STUDY`, `NOTHING_PENDING` y, en `/consent-templates`,
`NAME_TAKEN`; 403 `NOT_YOUR_ENCOUNTER`, `CONFIDENTIAL`.

`GET /specialties` devuelve el catálogo de especialidades (`id`, `name`, `confidential` y `hasForm`: su consulta tiene
campos propios).

## Formularios por especialidad

Solo Administrador. `:id` es el de la especialidad. Validaciones en
[`form.ts`](../../packages/@medicalos/validations/src/form.ts); cómo se versionan, en el
[modelo de datos](../arquitectura/modelo-de-datos.md#form_templates-form_template_versions-form_responses).

| Endpoint | Cuerpo | Auditoría |
|---|---|---|
| `GET /forms` | — `id`, `name`, `confidential`, `providers`, `status` y `fieldCount` de cada especialidad | — |
| `GET /forms/:id` | — Además `version`, `definition` y `hasBase` | — |
| `PUT /forms/:id` | `version` (la que se editaba, `0` si no había) y `definition`. Un campo nuevo va sin `key` | `form.publish` |
| `POST /forms/:id/base` | — Vuelve al de fábrica | `form.restore` |
| `PATCH /forms/:id` | `active`: dejar de usarlo o volver a usarlo | `form.status` |

`status`: `BASE` (de fábrica), `CUSTOM` (lo cambió la clínica), `OFF` (sin usar) o `NONE` (no tiene). Los cambios aplican
a las consultas que se abran después. 409 `FORM_CHANGED` si alguien publicó otra versión mientras se editaba; 400 con la
ruta del campo (`definition.sections.0.fields.2.type`) si se cambia el tipo, la unidad o la escala de uno ya publicado.

## Cobros y caja

Permisos en la [matriz](../arquitectura/autenticacion-y-permisos.md#matriz-de-permisos-por-endpoint).
Validaciones en [`billing.ts`](../../packages/@medicalos/validations/src/billing.ts). Los montos se
devuelven en pesos, como texto (`"600.00"`).

| Endpoint | Cuerpo | Auditoría |
|---|---|---|
| `GET /charges` | — Filtros `status=pending`, `patientId`, `appointmentId`; a lo más 200 | — |
| `GET /charges/:id` | — Con conceptos, pagos y `quote` (`id`, `folio`) si salió de un presupuesto | `charge.read` |
| `POST /charges` | `appointmentId` o `patientId` (con `branchId` si hay varias sucursales), `items` (`serviceId` o `description` y `unitPrice`; `quantity`), `discount`, `discountReason` | `charge.create` |
| `POST /charges/:id/payments` | `amount`, `method`, `notes` opcional | `charge.pay` |
| `POST /charges/:id/refunds` | `paymentId`, `amount`, `method`, `reason` | `charge.refund` |
| `PATCH /charges/:id/discount` | `discount` (total), `discountReason` | `charge.discount` |
| `POST /charges/:id/cancellation` | `reason` | `charge.cancel` |
| `GET /cash-sessions` | — Sucursales con su caja abierta y los últimos 30 cortes | — |
| `GET /cash-sessions/:id` | — Con totales y movimientos | `cash.read` |
| `POST /cash-sessions` | `branchId`, `openingAmount` | `cash.open` |
| `POST /cash-sessions/:id/movements` | `kind` (`IN`, `OUT`), `amount`, `concept` | `cash.movement` |
| `POST /cash-sessions/:id/closing` | `countedAmount`, `notes` opcional | `cash.close` |

Errores 409 con `code`: `ALREADY_CHARGED` (con `chargeId`), `BRANCH_REQUIRED`, `SERVICE_UNAVAILABLE`,
`DISCOUNT_TOO_HIGH`, `AMOUNT_TOO_HIGH`, `CHARGE_CANCELLED`, `HAS_PAYMENTS`, `CASH_CLOSED`, `CASH_OPEN`.

## Presupuestos

Dentales. Permisos en la [matriz](../arquitectura/autenticacion-y-permisos.md#matriz-de-permisos-por-endpoint);
validaciones en [`quote.ts`](../../packages/@medicalos/validations/src/quote.ts). Montos en pesos, como texto.

| Endpoint | Cuerpo | Auditoría |
|---|---|---|
| `GET /patients/:id/quotes` | — Los 100 más recientes | `patient.quotes.read` |
| `GET /patients/:id/quote-options` | — `providers` (dentistas) y `planned`: lo por hacer del odontograma, junto por pieza, con `quotedIn` (folio que ya lo incluye) | `patient.dental.read` |
| `POST /patients/:id/quotes` | `items` (`serviceId`, `description` o `entryIds`; `unitPrice`, `quantity`), `validUntil`, `notes`, `providerId`, `branchId`, `discount` y `discountReason` (solo Administrador) | `quote.create` |
| `GET /quotes/:id` | — Con conceptos y `letterhead` | `quote.read` |
| `POST /quotes/:id/acceptance`, `POST /quotes/:id/rejection` | — Se puede corregir mientras siga vigente | `quote.accept`, `quote.reject` |
| `GET /quotes/to-charge` | — Aceptados sin cobro vigente, con `patient`; los más antiguos primero, a lo más 100 | — |
| `POST /quotes/:id/charge` | — Abre su cuenta, con sus conceptos y descuento, y la devuelve. Se paga en `/charges/:id/payments` | `charge.create` |
| `POST /quotes/:id/cancellation` | `reason` (300) | `quote.cancel` |

`charge` es su cuenta vigente (`id`, `status`, `paid`, `balance`), o `null` si no tiene o el rol no ve cobros; `charged`
dice a todos si ya se cobra. `status`: `PENDING`, `EXPIRED`, `ACCEPTED`, `REJECTED` o `CANCELLED`. `validUntil` va de hoy a un año. Sin `providerId`
firma quien lo hace, si es dentista, o el único que haya. Errores: 409 `PROVIDER_REQUIRED`, `BRANCH_REQUIRED`,
`SERVICE_UNAVAILABLE`, `ENTRY_NOT_PLANNED`, `INVALID_VALIDITY`, `DISCOUNT_TOO_HIGH`, `AMOUNT_TOO_HIGH`, `QUOTE_EXPIRED`,
`QUOTE_CANCELLED`, `QUOTE_CHARGED` (tiene un cobro vigente), `QUOTE_NOT_ACCEPTED`, `ALREADY_CHARGED` (con `chargeId`);
403 `NOT_DENTAL`, `DISCOUNT_FORBIDDEN`, `NOT_YOUR_QUOTE`.

## Bitácora

### `GET /audit-logs`

Solo `CLINIC_ADMIN`. Quién vio o cambió qué, 50 por página, de lo más reciente a lo más antiguo. Auditado (`audit.read`). Ver
[auditoría](../arquitectura/auditoria.md#consultarla).

| Parámetro | |
|---|---|
| `userId`, `patientId` | Quién lo hizo; sobre qué paciente (también dado de baja) |
| `kind` | `READ`, `CHANGE` o `EXPORT` |
| `from`, `to` | `AAAA-MM-DD`, en la zona de la clínica, ambos días incluidos |
| `before` | `id` del último registro visto: trae los anteriores |

```jsonc
{
  "items": [{
    "id": "…", "at": "…", "by": { "firstName": "…", "lastName": "…" } | null, "kind": "CHANGE",
    "action": "patient.update",   // null: consulta confidencial que no puede leer
    "patient": { "id": "…", "firstName": "…", "lastName": "…", "deleted": false } | null,
    "subject": null,              // persona del equipo afectada
    "folio": null,                // del cobro, presupuesto o documento
    "fields": ["phone"],          // solo de la ficha y del equipo
    "ip": "…"
  }],
  "hasMore": true,
  "patient": null                 // el del filtro
}
```

## Reportes

Todos piden `from` y `to` (`AAAA-MM-DD`, ambos incluidos, hasta un año), en la zona horaria de la clínica. Ingresos y actividad
aceptan `group` (`day`, `week` o `month`) para su serie; sin él va por día y, si pasa de 31 días, por mes. Una semana empieza en
lunes y se identifica con su primer día dentro del periodo.

| Endpoint | Respuesta |
|---|---|
| `GET /reports/income` | Pagos menos reembolsos: total, `series`, por forma de pago, por profesional de la cita y por servicio (`byService`: cada pago se reparte entre los conceptos de su cobro según su importe; `null`, los que no son del catálogo); lo cobrado por concepto, pagado o no; y lo que se debe hoy |
| `GET /reports/activity` | `series` de citas (sin las canceladas) y consultas; citas por estado, servicio y hora (`byHour`: día de la semana, 1 = lunes, y hora local); citas y consultas por profesional; consultas iniciadas, sin las canceladas; pacientes nuevos, atendidos y recurrentes; consultas y pacientes por diagnóstico (`byDiagnosis`), sin las `confidential` de especialidades confidenciales |
| `GET /reports/payments` | Pagos y reembolsos uno por uno, para descargarlos. Auditado (`report.payments.export`) |

`GET /encounters/drafts` devuelve las consultas propias sin firmar (hasta 20), para el inicio.
`GET /encounters/recent-patients`, los últimos cinco pacientes que atendió quien pregunta, con `lastSeenAt`.

## Suscripción

Solo Administrador. Flujo completo en [suscripción y cobro](../arquitectura/suscripcion-y-cobro.md).

| Endpoint | Respuesta |
|---|---|
| `GET /subscription` | `{ enabled, subscription }`. `enabled` es `false` sin Stripe configurado. `subscription` es `null` o `{ plan, interval, price, renewsAt, endsAt, inTrial, paymentDue }` |
| `POST /subscription/checkout` | Cuerpo `{ plan, interval }` (`month` o `year`). `{ id, url }`: página de Stripe para contratar o, si ya hay suscripción, para confirmar el cambio. 409 `PLAN_TOO_SMALL` (con `doctors` y `branches` en uso) o `SAME_PLAN` |
| `POST /subscription/portal` | `{ id, url }`: portal de Stripe para la forma de pago, los recibos y cancelar. 409 `NO_SUBSCRIPTION` |

503 `BILLING_DISABLED` sin Stripe configurado; 502 `BILLING_UNAVAILABLE` si Stripe falla.

`POST /webhooks/stripe` recibe los avisos de Stripe: público, con firma. 204, o 400 si la firma no es válida.

## Cuenta

Endpoints del portal raíz, fuera de cualquier clínica: `@SessionOnly()` (token de Clerk del portal
raíz, sin `x-tenant-slug`). Validaciones en
[`signup.ts`](../../packages/@medicalos/validations/src/signup.ts). Flujo completo en
[registro de clínicas](../arquitectura/registro-de-clinicas.md).

### `GET /account/signup-config`

`{ accessCodeRequired, trialDays }`.

### `GET /account/slug-availability?slug=`

`{ slug, available, reason? }`; `reason` es `TAKEN` o `RESERVED`. Slug de 3–30 caracteres, letras
minúsculas sin acentos, números y guiones (400 si no).

### `GET /account/clinics`

Clínicas de las organizaciones de Clerk de la persona, salvo las suspendidas:
`[{ name, slug, url }]`.

### `POST /account/clinics`

Cuerpo: `clinicName` (2–200), `slug`, `firstName`, `lastName` (1–100) y `accessCode` (si se pide).
Responde 201 con `{ name, slug, url, organizationId }`. Errores: 400 (código de acceso incorrecto,
slug reservado o inválido), 403 `CLINIC_LIMIT`, 409 `SLUG_TAKEN` o `EMAIL_NOT_VERIFIED`, 502 si falló
un paso del alta (ya se deshizo).

