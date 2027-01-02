# Modelo de datos

Fuente de verdad: los `schema.prisma` de [`packages/@medicalos/db/prisma`](../../packages/@medicalos/db/prisma).
Este documento explica el porqué de cada tabla; si algo no coincide, manda el schema.

## Convenciones

- Ids `uuid` generados por la base.
- Tablas y columnas en `snake_case` (`@@map`/`@map`), modelos y campos en `camelCase` en TypeScript.
- Fechas `timestamptz(3)` en UTC; se convierten a la zona de la clínica (`tenants.timezone`,
  por defecto `America/Mexico_City`) al presentarlas.
- Fechas de calendario sin hora (nacimiento) en `date`, y en la API como `AAAA-MM-DD`.
- Horas de agenda recurrente como texto `HH:mm` en hora local de la clínica.
- Importes en `decimal(10,2)` con `currency` (por defecto `MXN`). Nunca `float`.
- Borrado lógico con `deleted_at` en datos clínicos; las consultas filtran `deleted_at IS NULL`.
- Relaciones clínicas con `onDelete: Restrict`: no se borra un paciente o médico con historial.

## Schema `public`

| Tabla | Para qué |
|---|---|
| `tenants` | Registro de clínicas: slug, nombre, schema, estado, plan, zona horaria, organización de Clerk, cliente/suscripción de Stripe, hasta qué día está pagada si paga por fuera (`paid_until`) y datos del responsable para el aviso de privacidad (`legal_name`, `privacy_address`, `privacy_email`, `privacy_phone`, `privacy_notice_updated_at`) y la cuenta de Clerk que la registró por autoservicio (`created_by_clerk_user_id`). También la ubicación de su logotipo (`logo_key`) y cuándo se cerró el asistente inicial y se ocultó "Primeros pasos" (`onboarding_completed_at`, `setup_list_hidden_at`) |

Estados (`TenantStatus`): `TRIALING`, `ACTIVE`, `PAST_DUE`, `SUSPENDED`, `CANCELLED`.
Planes (`PlanType`): `STARTER`, `CLINICA`, `PRO`.

## Schema de cada clínica

```mermaid
erDiagram
  users ||--o| providers : "es médico"
  branches ||--o{ rooms : "tiene"
  branches ||--o{ schedules : "turnos en"
  rooms ||--o{ schedules : "turnos en"
  branches ||--o{ appointments : "citas en"
  rooms ||--o{ appointments : "citas en"
  providers ||--o{ provider_services : "ofrece"
  services ||--o{ provider_services : "lo ofrecen"
  services ||--o{ appointments : "se agenda como"
  users ||--o{ audit_logs : "hace"
  providers ||--o{ schedules : "disponibilidad semanal"
  providers ||--o{ schedule_blocks : "bloqueos"
  providers ||--o{ appointments : "atiende"
  patients ||--o{ appointments : "agenda"
  patients ||--o{ charges : "debe"
  appointments |o--o{ charges : "se cobra en"
  charges ||--|{ charge_items : "conceptos"
  charges ||--o{ payments : "se paga con"
  payments |o--o{ payments : "se reembolsa con"
  patients ||--o{ quotes : "presupuestos"
  providers ||--o{ quotes : "propone"
  providers ||--o{ note_templates : "reutiliza"
  quotes ||--|{ quote_items : "conceptos"
  quotes |o--o{ charges : "se cobra en"
  quote_items }o--o{ dental_chart_entries : "cubre"
  branches ||--o{ cash_sessions : "caja"
  cash_sessions |o--o{ payments : "recibe"
  cash_sessions ||--o{ cash_movements : "entradas y salidas"
  patients ||--o{ arco_requests : "solicita"
  users ||--o{ arco_requests : "registra y resuelve"
  patients ||--o| patient_medical_history : "antecedentes"
  patients ||--o{ patient_history_versions : "versiones de antecedentes"
  patients }o--o{ patient_tags : "etiquetas"
  patients ||--o{ patient_files : "archivos"
  patients ||--o{ patient_allergies : "alergias"
  patients ||--o{ patient_medications : "medicamentos"
  specialties ||--o{ providers : "ejerce"
  specialties ||--o{ patient_specialty_records : "de"
  patients ||--o{ patient_specialty_records : "apartados"
  patient_specialty_records ||--o{ encounters : "consultas"
  appointments |o--o| encounters : "se atiende en"
  providers ||--o{ encounters : "atiende"
  encounters ||--o{ vital_signs : "mide"
  encounters ||--o{ encounter_diagnoses : "diagnostica"
  encounters ||--o{ encounter_addenda : "se corrige con"
  encounters ||--o{ clinical_documents : "emite"
  clinical_documents |o--o{ patient_files : "se firma en"
  specialties ||--o{ form_templates : "se captura con"
  form_templates ||--o{ form_template_versions : "versiones"
  encounters ||--o| form_responses : "responde"
  form_template_versions ||--o{ form_responses : "con la versión"

  users { uuid id string clerk_id string email enum role bool is_active }
  providers { uuid id uuid user_id string specialty string license_number int default_duration }
  branches { uuid id string name string address char phone bool is_active }
  rooms { uuid id uuid branch_id string name bool is_active }
  services { uuid id string name int duration_minutes decimal price bool is_active }
  provider_services { uuid provider_id uuid service_id }
  schedules { uuid id uuid provider_id uuid branch_id uuid room_id smallint day_of_week char start_time char end_time }
  schedule_blocks { uuid id uuid provider_id timestamptz starts_at timestamptz ends_at }
  patients { uuid id int record_number string first_name string last_name date date_of_birth enum sex char curp string phone timestamptz deleted_at }
  appointments { uuid id uuid provider_id uuid patient_id uuid branch_id uuid room_id uuid service_id timestamptz starts_at timestamptz ends_at enum status }
  charges { uuid id int folio uuid patient_id uuid appointment_id uuid quote_id uuid branch_id decimal total decimal paid timestamptz cancelled_at }
  charge_items { uuid id uuid charge_id uuid service_id string description int quantity decimal unit_price }
  payments { uuid id int folio uuid charge_id uuid refund_of_id decimal amount enum method uuid cash_session_id }
  quotes { uuid id int folio uuid patient_id uuid provider_id uuid branch_id decimal total date valid_until enum response timestamptz cancelled_at }
  quote_items { uuid id uuid quote_id uuid service_id string description string detail int quantity decimal unit_price }
  cash_sessions { uuid id uuid branch_id decimal opening_amount decimal expected_amount decimal counted_amount timestamptz closed_at }
  cash_movements { uuid id uuid cash_session_id enum kind decimal amount string concept }
  audit_logs { uuid id uuid user_id string action string entity_type uuid entity_id json changes }
  arco_requests { uuid id uuid patient_id enum type enum status date received_on date due_on }
  patient_medical_history { uuid patient_id enum blood_type bool no_known_allergies bool no_current_medications text family_history }
  patient_history_versions { uuid id uuid patient_id json data uuid created_by_id timestamptz created_at }
  patient_tags { uuid id string name }
  patient_allergies { uuid id uuid patient_id string substance enum category enum severity timestamptz removed_at }
  patient_medications { uuid id uuid patient_id string name string dosage timestamptz removed_at }
  specialties { uuid id string name string search_name bool confidential }
  patient_specialty_records { uuid id uuid patient_id uuid specialty_id uuid primary_provider_id }
  encounters { uuid id uuid specialty_record_id uuid appointment_id uuid provider_id enum status timestamptz signed_at }
  vital_signs { uuid id uuid encounter_id decimal weight_kg smallint systolic timestamptz measured_at }
  encounter_diagnoses { uuid id uuid encounter_id string cie10_code string description bool is_primary }
  note_templates { uuid id uuid provider_id string name string current_illness string physical_exam string plan string prognosis }
  encounter_addenda { uuid id uuid encounter_id uuid author_id string reason string content }
  consent_templates { uuid id string title string procedure string risks string benefits string alternatives string authorization }
  clinical_documents { uuid id uuid encounter_id enum type int folio json content json letterhead timestamptz cancelled_at }
  form_templates { uuid id uuid specialty_id string name bool is_active }
  form_template_versions { uuid id uuid template_id int version int base_version json definition timestamptz published_at }
  form_responses { uuid id uuid encounter_id uuid form_version_id json data }
```

### `users`
Personal de la clínica. `clerk_id` liga con Clerk; `role` (`CLINIC_ADMIN`, `DOCTOR`,
`RECEPTIONIST`, `ASSISTANT`, `NURSE`, `ACCOUNTANT`) es el que evalúa la API. `is_active = false` corta el acceso sin borrar historial.

- Invitación pendiente: `clerk_id` vacío, con `clerk_invitation_id` e `invited_at`. Se liga sola la
  primera vez que la persona entra con ese correo verificado (ver
  [autenticación](autenticacion-y-permisos.md#invitar-al-personal)).
- `email` siempre en minúsculas (`CHECK users_email_lowercase_check`) y único.

### `providers`
Perfil clínico de un usuario con rol `DOCTOR` (o `CLINIC_ADMIN` que también da consulta):
especialidad, **cédula profesional** (única) y duración estándar de consulta (5 a 240 min, 30 por
defecto). El plan limita cuántos médicos con acceso hay (`maxDoctors`); uno desactivado no cuenta.

### `branches` y `rooms`
Sucursales de la clínica y sus consultorios. Toda clínica tiene al menos una sucursal: la migración
`sucursales_y_consultorios` crea "Principal" (también en clínicas nuevas, porque el alta aplica todas
las migraciones) y le asigna los horarios y citas que ya existían.

- Los nombres son únicos sin distinguir mayúsculas: por clínica en `branches` y por sucursal en
  `rooms`. La base tiene el índice único exacto; la API además compara sin mayúsculas.
- No se borran, se desactivan (`is_active`). La API no deja desactivar la última sucursal activa ni
  una sucursal o consultorio con turnos activos o citas próximas.
- `PLAN_LIMITS.maxBranches` limita las sucursales **activas** (1, 2 o sin límite). Los consultorios no
  tienen límite.
- `CHECK branches_phone_check`: teléfono de 10 dígitos.

### `services` y `provider_services`
Catálogo de servicios y tipos de consulta: nombre (único sin distinguir mayúsculas), descripción
opcional, duración en minutos y precio en pesos (`DECIMAL(10,2)`). `provider_services` dice qué
médicos ofrecen cada uno.

- No se borran, se desactivan (`is_active`); las citas que ya lo tienen lo conservan.
- `CHECK services_duration_check` (5–240, múltiplo de 5) y `services_price_check` (no negativo).
- El precio es uno por servicio; las tarifas por médico serían una columna nueva en
  `provider_services`, sin migrar datos.

### `schedules` y `schedule_blocks`
Disponibilidad semanal recurrente (`day_of_week` 0 = domingo … 6 = sábado, horas locales `HH:mm`)
y bloqueos puntuales (vacaciones, juntas) guardados en UTC. Se permiten turnos partidos; la API
rechaza turnos empalmados el mismo día. La agenda disponible = horario semanal − bloqueos − citas no
canceladas, dividida en espacios de la duración de la consulta contados desde el inicio de cada
turno (ver `apps/api/src/agenda/availability.ts`). Las horas locales se convierten con la zona
horaria de la clínica (`tenants.timezone`).

Restricciones `CHECK` en la base (migración `agenda_checks`): día 0–6, horas `HH:mm` válidas,
inicio antes del fin en horarios, bloqueos y citas, y duración de consulta 5–240.

Cada turno tiene sucursal (`branch_id`, obligatoria) y consultorio opcional (`room_id`), que debe ser
de esa sucursal (lo valida la API). `schedules_room_no_overlap` (`EXCLUDE USING gist`) impide que dos
turnos activos usen el mismo consultorio el mismo día a horas encimadas. La disponibilidad también
descuenta las citas de otros médicos en el consultorio del turno.

### `patients`
Datos de identificación. Notas:

- `record_number`: número de expediente, consecutivo por clínica y único. Lo asigna una secuencia, así que puede
  haber huecos; a los pacientes que ya existían se les numeró por antigüedad.
- `curp` opcional y única por clínica.
- `phone` siempre como 10 dígitos (lo normaliza la validación).
- `search_name`: nombre y apellidos en minúsculas y sin acentos, para buscar "gomez" → "Gómez".
  Lo mantiene la API al crear y editar.
- `consent_given_at`: momento en que se aceptó el aviso de privacidad. Obligatorio al crear.
- `deleted_at`: baja lógica; el expediente se conserva por retención (NOM-004).
- `reminders_opt_out_at`: momento en que el paciente se opuso a recibir recordatorios y avisos
  (derecho de oposición); `null` si los acepta. Con valor no se le envía ningún recordatorio.
- Datos personales opcionales: `address`, `occupation`, `marital_status` y el contacto de emergencia
  (`emergency_contact_name`, `_relationship`, `_phone`, este último en 10 dígitos).

### `patient_medical_history`, `patient_allergies`, `patient_medications`
Información médica general de la ficha (antecedentes de la NOM-004), aparte de `patients` porque solo
la leen Médico, Enfermería y Administrador. Es del paciente, no de una consulta ni de una especialidad
([ADR 0007](../adr/0007-formularios-por-especialidad.md)).

- `patient_medical_history` (1 a 1, se crea al capturar algo): tipo de sangre, antecedentes
  heredofamiliares, personales patológicos (enfermedades crónicas, cirugías, otros) y no patológicos
  (tabaquismo y alcohol como catálogo, el resto en texto), gineco-obstétricos (menarca, gestas, partos,
  cesáreas y abortos con `CHECK` de rango) y observaciones. Guarda quién la actualizó por última vez.
- `no_known_allergies` / `no_current_medications`: el paciente **niega** alergias o no toma
  medicamentos, distinto de "no se ha preguntado" (sin fila o en `false` sin registros). La API no los
  acepta si hay registros vigentes y los apaga al registrar uno.
- `patient_allergies` (sustancia, tipo, reacción, gravedad) y `patient_medications` (nombre, dosis):
  no se borran. Quitar un registro llena `removed_at` y `removed_by_id`, para conservar el historial
  del expediente; la exportación ARCO los incluye con su fecha.

### `patient_history_versions`
Copia completa de los antecedentes cada vez que cambian (`data`, JSON con las columnas de
`patient_medical_history`), con quién y cuándo. La escribe un trigger, para que ningún camino se la salte, y solo si
algo cambió. Append-only: otro trigger rechaza `UPDATE` y `DELETE`. La API compara cada versión con la anterior.

### `patient_tags`
Etiquetas de la clínica (nombre único sin distinguir mayúsculas y `color`, de una lista fija) y su relación con los pacientes
(`_PatientToPatientTag`). Son administrativas: no deben usarse para diagnósticos, porque las ve todo el personal que
abre fichas. Eliminar una etiqueta la quita de los pacientes.

### `patient_files`
Datos de los [archivos adjuntos](archivos.md): categoría, nombre, formato, tamaño, quién lo subió y la clave con la que
está en el almacenamiento (`storage_key`). El contenido no está en Postgres. Quitar marca `removed_at` y conserva el
archivo. La fotografía no es un adjunto: su clave está en `patients.photo_key`.

`encounter_id` lo liga a una consulta y decide quién lo lee si la especialidad es confidencial; vacío, es solo de la
ficha. `tooth` es la pieza (FDI) y solo va en los de una consulta dental. No los congela la firma: los resultados
suelen llegar después.

`document_id` señala el consentimiento emitido del que es la versión firmada, o la orden de estudios de la que es resultado.
En ese caso `study_items` dice cuáles de sus estudios trae, por su lugar en la orden, que ya no cambia. Exige consulta, y
categoría `CONSENT` o bien `STUDY`/`XRAY` con al menos un estudio (`CHECK`).

### `appointments`
Cita entre un médico y un paciente. Estados (`AppointmentStatus`):

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> CONFIRMED
  PENDING --> WAITING
  PENDING --> IN_PROGRESS
  PENDING --> CANCELLED
  PENDING --> NO_SHOW
  CONFIRMED --> WAITING
  CONFIRMED --> IN_PROGRESS
  CONFIRMED --> CANCELLED
  CONFIRMED --> NO_SHOW
  WAITING --> IN_PROGRESS
  WAITING --> CANCELLED
  IN_PROGRESS --> COMPLETED
  COMPLETED --> [*]
  CANCELLED --> [*]
  NO_SHOW --> [*]
```

- Las transiciones viven en `APPOINTMENT_TRANSITIONS` (`@medicalos/types`) y la API las hace cumplir.
  Se puede pasar a consulta sin confirmar ni registrar la llegada, y `NO_SHOW` solo se permite
  después de la hora de inicio (y no si el paciente ya llegó). El cambio es optimista: se actualiza solo si el
  estado sigue siendo el que se leyó.
- `WAITING` (en espera) es que el paciente llegó: guarda `arrived_at` y solo se registra el día de la
  cita, en la zona horaria de la clínica. `CHECK appointments_arrival_check` exige `arrived_at` en ese
  estado.
- Al cancelar se guardan `cancelled_at` y `cancellation_reason`. Una cita cancelada libera su horario.
- La restricción `appointments_no_overlap` (`EXCLUDE USING gist`, con la extensión `btree_gist` en
  `public`) impide en la base que un médico tenga dos citas no canceladas encimadas, aunque dos
  personas agenden al mismo tiempo. Rangos `[inicio, fin)`: una cita puede empezar justo cuando
  termina otra.
- La cita hereda `branch_id` y `room_id` del turno en el que cae; no se eligen por separado.
- `service_id` es opcional: con servicio (activo y ofrecido por el médico) la cita dura lo que dura
  el servicio; sin él, la consulta estándar del médico.
  `appointments_room_no_overlap` impide dos citas no canceladas encimadas en el mismo consultorio.

### `specialties` y `patient_specialty_records`
Especialidades de la clínica (catálogo base sembrado por la migración) y el **apartado** de cada paciente
en una especialidad, que se abre con su primera consulta. `providers.specialty` sigue siendo texto;
`providers.specialty_id` es su especialidad del catálogo y lo mantiene la API (`resolveSpecialtyId`): si
el texto no está en el catálogo, la agrega. Psicología y psiquiatría nacen `confidential`.

### `encounters`, `vital_signs`, `encounter_diagnoses`, `encounter_addenda`
La consulta y su nota (NOM-004; [ADR 0007](../adr/0007-formularios-por-especialidad.md)). Estados `DRAFT`,
`SIGNED` y `CANCELLED`.

- `appointment_id` es único y opcional (paciente sin cita). `started_at` vacío: Enfermería la abrió para
  tomar signos vitales y el médico aún no empieza.
- **Firmada es inmutable.** Triggers rechazan cualquier cambio a la consulta, sus signos vitales y sus
  diagnósticos (`encounter_signed`). Se corrige con `encounter_addenda`, que es append-only.
- **Cancelada** (`cancelled_at`): un borrador abierto por error. No se borra, para conservar lo que se escribió, pero sale del
  expediente, la evolución y los reportes (`NOT_CANCELLED` en la API). Se desliga de la cita, para que se pueda atender de
  nuevo, y los mismos triggers impiden cambiarla.
- `vital_signs`: una fila por toma, con rangos en `CHECK` (los mismos de `VITAL_RANGES` en
  `@medicalos/validations`). El IMC se calcula, no se guarda.
- `encounter_diagnoses`: texto y código CIE-10 opcional, con a lo más un principal. Solo se valida la
  forma del código; el catálogo oficial no está cargado.
- Índice parcial `encounters_open_walk_in_key`: un profesional tiene una sola consulta abierta sin cita
  por apartado.

### `note_templates`
Textos que un profesional reutiliza en sus notas. Solo los ve él. Lleva al menos un texto (`CHECK`) y el nombre es único por
profesional sin distinguir mayúsculas (índice). Al usarla se copia: cambiarla o borrarla no toca ninguna consulta. No debe
tener datos de pacientes; la pantalla lo advierte al guardar.

### `form_templates`, `form_template_versions`, `form_responses`
El formulario propio de cada especialidad ([ADR 0007](../adr/0007-formularios-por-especialidad.md)). De fábrica lo
tienen medicina general, nutrición, psicología, fisioterapia y odontología; el administrador los cambia, o
crea el de otra especialidad, en Configuración → Formularios. Sin formulario se atiende solo con la nota.

- Los de fábrica viven en código
  ([`base-forms.ts`](../../packages/@medicalos/validations/src/base-forms.ts)). La API los copia a la clínica la
  primera vez que se abre una consulta de esa especialidad, y publica una versión nueva cuando el de fábrica avanza.
  `base_version` dice de cuál es copia; vacía, la clínica la modificó y ya no se actualiza sola.
- **Una versión publicada no cambia ni se borra** (trigger). Cada respuesta apunta a la suya: una consulta anterior
  siempre se lee con las etiquetas y opciones con que se capturó.
- La consulta recibe la versión vigente al abrirse y la conserva mientras es borrador. Firmada, el mismo trigger de
  los signos vitales congela la respuesta.
- El editor publica una versión nueva con `base_version` vacía; volver al de fábrica publica otra copia de este. Dejar
  de usarlo solo apaga `is_active`.
- Una clave significa lo mismo en todas las versiones: la API rechaza reutilizarla con otro tipo, unidad o escala. A los
  campos nuevos de la clínica les pone una propia (`c_…`), que no choca con las de fábrica.
- `data` guarda solo lo contestado, por clave. La base no conoce su forma: la valida la API con `formChangesSchema`.

### `clinical_documents`
Recetas, órdenes de estudios, indicaciones, certificados, constancias, consentimientos informados y resúmenes clínicos, siempre de una
consulta. La hoja de la propia consulta no se guarda aquí: la nota firmada ya no cambia.

- `content` es JSON según `type` ([`document.ts`](../../packages/@medicalos/validations/src/document.ts)) y
  `letterhead` copia los datos impresos (clínica, logotipo, domicilio, profesional y paciente) al emitir: así una
  reimpresión es idéntica aunque después cambien.
- **Inmutable**: un trigger (`document_immutable`) solo permite cancelarlo, una vez y con motivo.
- `folio`: consecutivo de la clínica; puede tener saltos.
- Un consentimiento (`CONSENT`) se firma en papel. Su versión firmada es el `patient_files` cuyo `document_id` lo señala, a
  lo más uno vigente (índice parcial): el documento no cambia al firmarse. Sin él, está pendiente de firma.
- Una orden (`STUDY_ORDER`) está pendiente mientras algún estudio no aparezca en los `study_items` de sus archivos vigentes.
  No se guarda ese estado: se calcula. `study_order_closures` marca aquellas de las que ya no se espera lo que falta, con
  motivo; va aparte porque el documento emitido no cambia. Volver a esperarlo borra la fila (queda en la bitácora).

### `consent_templates`
Textos de consentimiento de la clínica, con título único sin distinguir mayúsculas. Al emitir se copian a `content`:
cambiarlos o borrarlos no toca lo emitido.

### `charges`, `charge_items` y `payments`
Un cobro es la cuenta de un paciente, opcionalmente de una cita o de un presupuesto aceptado (una sola vigente por cada
uno). Se paga en uno
o varios pagos (`CASH`, `TRANSFER`, `CARD`). No incluye facturación (CFDI).

- El estado se calcula: por cobrar, pago parcial, pagado o cancelado. `paid` es la suma de pagos menos
  reembolsos; la API lo actualiza en la misma transacción que el pago, con la cuenta bloqueada.
- `CHECK`: `total = subtotal - discount`, `0 <= paid <= total`, el descuento lleva motivo y solo se
  cancela lo que no tiene dinero pagado.
- Los conceptos copian nombre y precio del servicio.
- Un reembolso es un pago con `refund_of_id` y motivo. La cuenta vuelve a deber ese monto: se ajusta con
  descuento o se cancela.
- Pagos y conceptos no se editan ni se borran (trigger `billing_append_only`); un cobro cancelado no cambia.

### `quotes`, `quote_items` y `quote_item_entries`
Presupuesto dental: lo que costaría un tratamiento, con folio, vigencia y membrete copiado como en
`clinical_documents`.

- Cada concepto puede cubrir tratamientos `PLANNED` del odontograma (`quote_item_entries`). Copia el nombre del servicio
  y el texto del tratamiento; el precio lo pone quien lo hace y puede diferir del catálogo.
- **Inmutable**: los triggers (`quote_immutable`) solo permiten registrar la respuesta o cancelarlo, con motivo. Un
  cambio es otro presupuesto.
- `response` es `ACCEPTED` o `REJECTED`. El vencimiento se calcula con `valid_until` en la zona de la clínica; lo ya
  aceptado sigue aceptado después de esa fecha.
- Aceptado, se cobra en una cuenta (`charges.quote_id`), una sola vigente por presupuesto. Mientras exista no cambia la
  respuesta ni se cancela; la API bloquea la fila del presupuesto para que no ocurran las dos cosas a la vez.

### `cash_sessions` y `cash_movements`
Turno de caja de una sucursal, con una sola abierta a la vez (índice parcial). El efectivo, cobrado o
reembolsado, exige caja abierta (`payments_cash_check`); tarjeta y transferencia quedan ligadas a ella si la hay.

- Efectivo esperado = apertura + cobros − reembolsos en efectivo + entradas − salidas. Al cerrar se guarda
  junto con lo contado; una caja cerrada no cambia.

### `arco_requests`
Solicitudes de derechos ARCO de un paciente (también de pacientes dados de baja). Tipos
(`ArcoRequestType`): `ACCESS`, `RECTIFICATION`, `CANCELLATION`, `OPPOSITION`,
`CONSENT_REVOCATION`. Estados (`ArcoRequestStatus`): `PENDING`, `COMPLETED`, `DENIED`.

- `received_on` y `due_on` son fechas de calendario de la clínica; `due_on` = 20 días hábiles después
  de `received_on` (`arcoDueDate` en `@medicalos/types`, con los feriados de la LFT).
- Al resolver se guardan `response`, `resolved_at` y `resolved_by_id`. El `CHECK`
  `arco_requests_resolution_check` exige que los tres existan si y solo si el estado no es `PENDING`;
  `arco_requests_due_check` impide un plazo anterior a la recepción.
- Resolver es optimista: solo se actualiza si sigue `PENDING` (409 `ALREADY_RESOLVED` si no).

### `dental_chart_entries`
Odontograma: un hallazgo o tratamiento por pieza (FDI) y superficie, con estado `EXISTING`, `PLANNED` o `DONE`. El
catálogo y las reglas (qué va por superficie, qué deja de aplicar) están en
[`dental.ts`](../../packages/@medicalos/types/src/dental.ts).

- Es **del paciente**, no de un apartado: una sola boca aunque lo atiendan ortodoncia y endodoncia.
- No se edita. Lo vigente es lo que no tiene `closed_at`; al registrar algo se cierra lo que reemplaza
  (`closed_by_entry_id`) y también se puede cerrar a mano (una lesión que sanó).
- Un trigger impide registrar, quitar, cerrar o reabrir desde una consulta firmada. Así, el odontograma de una consulta
  firmada se reconstruye como quedó ese día.
- Índices únicos parciales: lo mismo no está vigente dos veces en el mismo lugar.

### `audit_logs`
Bitácora append-only. Ver [auditoría](auditoria.md).

## Fuera del modelo por ahora

Archivos por consulta y facturas.

## Tipos duplicados

Los enums existen en Prisma y también en [`@medicalos/types`](../../packages/@medicalos/types/src/index.ts)
para que el web no dependa del cliente de Prisma. Al agregar un valor, cámbialo en los dos lugares.
