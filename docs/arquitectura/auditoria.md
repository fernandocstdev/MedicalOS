# Auditoría

Toda lectura o modificación de datos de pacientes queda registrada en `audit_logs`, dentro del schema
de la clínica. Responde a la NOM-024 (ver [normativa](../cumplimiento/normativa.md)) y a la
"trazabilidad de cambios" del alcance. Decisión: [ADR 0004](../adr/0004-bitacora-append-only.md).

## Qué se registra

| Columna | Contenido |
|---|---|
| `user_id` | Usuario que hizo la acción |
| `action` | `patient.read`, `patient.create`, `patient.update`, `patient.delete`, `patient.medical.read`, `patient.medical.update`, `patient.allergy.add`, `patient.changes.read`, `patient.payments.read`, `patient.files.read`, `patient.file.add`, `patient.file.place`, `patient.file.remove`, `patient-file.read`, `patient.photo.set`, `patient.photo.remove`, `patient-tag.create`, `patient-tag.update`, `patient-tag.delete`, `patient.encounters.read`, `patient.evolution.read`, `encounter.open`, `encounter.read`, `encounter.sheet.read`, `encounter.summary.read`, `encounter.update`, `encounter.sign`, `encounter.vitals.add`, `encounter.vitals.remove`, `encounter.dental.add`, `encounter.dental.remove`, `encounter.dental.close`, `encounter.dental.reopen`, `patient.dental.read`, `encounter.addendum.add`, `document.signed-file.set`, `document.result.add`, `document.result.remove`, `document.studies.close`, `document.studies.reopen`, `consent-template.create`, `consent-template.update`, `consent-template.delete`, `note-template.create`, `note-template.update`, `note-template.delete`, `patient.documents.read`, `encounter.documents.read`, `document.issue`, `document.read`, `document.cancel`, `charge.read`, `charge.create`, `charge.pay`, `charge.refund`, `charge.discount`, `charge.cancel`, `patient.quotes.read`, `quote.read`, `quote.create`, `quote.accept`, `quote.reject`, `quote.cancel`, `cash.read`, `cash.open`, `cash.movement`, `cash.close`, `report.payments.export` |
| `entity_type` / `entity_id` | Entidad afectada (`Patient`, `Encounter`…, UUID) |
| `changes` | `{ "fields": ["firstName", "phone"] }`: **solo los nombres** de los campos enviados. Del formulario de una consulta, sus claves: `form.waist_cm` |
| `ip_address` | IP de la persona. El portal la reenvía a la API con una clave compartida (`INTERNAL_API_KEY`); sin ella queda la del servidor web |
| `created_at` | Momento del registro |

Nunca se guardan valores: la bitácora no debe convertirse en una segunda copia de datos clínicos.
Para que `changes` sea exacto, el web envía en `PATCH` solo los campos que cambiaron.

Lo que decían antes los antecedentes médicos sí se conserva, pero en el expediente, no en la bitácora: ver
[`patient_history_versions`](modelo-de-datos.md#patient_history_versions).

La ficha muestra sus cambios en "Historial de cambios" (`GET /patients/:id/changes`): salen de aquí, sin las lecturas.

`GET /patients` (lista) no se audita; `GET /patients/:id` (ficha completa) sí.

Abrir un adjunto se registra al pedir su enlace (`patient-file.read`, con el id del archivo), no cada vez que se usa ese
enlace mientras dura.

## Consultarla

Configuración → Bitácora (`GET /audit-logs`, solo administradores): de lo más reciente a lo más antiguo, con filtros por persona,
paciente, tipo (lecturas, cambios, descargas) y fechas. La ficha enlaza a la de ese paciente.

- **Por paciente:** la fila guarda el registro afectado, no el paciente; el filtro busca también en sus citas, consultas,
  documentos, archivos, cobros, presupuestos y solicitudes ARCO.
- **Consultas confidenciales** ([ADR 0007](../adr/0007-formularios-por-especialidad.md)): a quien no puede leerlas le llega quién,
  cuándo y si leyó o cambió, sin la acción (`action: null`) ni el folio.
- **Campos cambiados:** solo los de la ficha y del equipo; los de una consulta describirían la nota.
- **Verla también se registra** (`audit.read`): a nombre del paciente si se filtró por uno; si no, de quien consulta. Si no se
  puede registrar, no se entrega.

## Garantías

- **Si no se puede auditar, no se responde.** El
  [`AuditInterceptor`](../../apps/api/src/audit/audit.interceptor.ts) escribe después de que el
  handler termina y antes de devolver la respuesta. Si la escritura falla, el request falla.
- **Append-only en la base.** Un trigger
  ([migración](../../packages/@medicalos/db/prisma/tenant/migrations/20261206220000_audit_logs_append_only/migration.sql))
  rechaza `UPDATE` y `DELETE` sobre `audit_logs`. La única excepción es el `ON DELETE SET NULL` de
  `user_id` cuando se borra un usuario.
- **Solo éxitos.** Un request que falla (404, 403, 400) no genera registro.

## Auditar un endpoint nuevo

```ts
@Get(':id')
@Audit({ action: 'appointment.read', entityType: 'Appointment' })               // id de params.id
@Post()
@Audit({ action: 'appointment.create', entityType: 'Appointment', entityId: 'response.id' })
```

Reglas:

- `action` con la forma `<entidad>.<verbo>`, en inglés y minúsculas. Se agrega, con el texto que verá el administrador, a
  `AUDIT_ACTION_LABELS` ([`types/src/audit.ts`](../../packages/@medicalos/types/src/audit.ts)); sin él no compila. Las que solo
  leen terminan en `.read` y las descargas en `.export`: de ahí sale el tipo.
- Si la entidad es nueva y pertenece a un paciente, agrégala en
  [`audit-log.service.ts`](../../apps/api/src/audit/audit-log.service.ts) para que salga en su bitácora.
- El id de la entidad debe ser UUID: viene de `params.id` o, con `entityId: 'response.id'`, del
  `id` de la respuesta.
- `@Audit` en un endpoint `@Public()` es un error de programación y hace fallar el request.
- Para casos que no encajan en el decorador, inyecta `AuditService` (el módulo es global) y llama a
  `record(db, entry)`.

Audita todo endpoint que lea o modifique información de un paciente identificable: citas, pagos,
notas, recetas, estudios, archivos.

## Pendiente

- Política de retención y respaldo de `audit_logs`.
