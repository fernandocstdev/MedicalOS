# 0007. Expediente con campos comunes y formularios versionados por especialidad

- Estado: Aceptada
- Fecha: 2026-12-08
- Actualización 2026-12-28, al construir los formularios:
  - Las plantillas de fábrica se copian la primera vez que se abre una consulta de la especialidad, no al dar de alta la
    clínica, y la API publica sola sus versiones nuevas. Así no hace falta un script por schema. `base_version` distingue
    las que modificó la clínica, que no se actualizan.
  - La versión vigente es la de número más alto; no hay `current_version_id`.
  - Quedan para cuando se usen: el tipo `date`, el tipo `component`, y quién publicó la versión (está en la bitácora).
  - El editor no guarda borradores: al guardar se publica la versión. Rechaza reutilizar una clave con otro tipo, unidad o
    escala; en las de fábrica lo cuida quien las escribe.

## Contexto

MedicalOS atiende clínicas de varias especialidades, y cada una registra cosas distintas en una
consulta: el médico general anota signos vitales y diagnóstico, el nutriólogo peso, grasa corporal y
circunferencias, el psicólogo notas de sesión y escalas, el dentista un odontograma. Además, la
propuesta de producto pide que cada clínica pueda ajustar sus formularios sin desarrollos a medida
([alcance, modelo híbrido](../producto/alcance-y-estado.md#modelo-de-datos-híbrido)).

Hoy no existe el expediente en el modelo: `providers.specialty` es texto libre y las consultas solo
existen como estados de la cita (`IN_PROGRESS`, `COMPLETED`). Esta decisión se toma antes de crear
las tablas porque cambiarla con datos clínicos reales obligaría a migrarlos.

Restricciones que importan:

- **NOM-004.** Un expediente por paciente en el establecimiento; contenido mínimo (historia clínica,
  notas de evolución con signos vitales, diagnóstico y plan); una nota firmada no se modifica, se
  corrige con adendas que conservan el original. Conservación de al menos 5 años.
- **NOM-024.** Catálogos oficiales (CIE-10) para diagnósticos y bitácora de accesos y cambios.
- **LFPDPPP.** Datos de salud = datos sensibles. Minimizar exposición; atender ARCO.
- **Arquitectura existente.** Un schema por clínica y `public` solo con `tenants`
  ([0001](0001-schema-por-clinica.md)); bitácora append-only sin valores
  ([0004](0004-bitacora-append-only.md)); API REST con esquemas Zod compartidos entre web y API
  ([0006](0006-api-rest.md)); migraciones compatibles hacia atrás en todas las clínicas.
- **Equipo de una persona.** Lo que se construya debe poder mantenerse sin un motor de formularios
  hecho a la medida de cada cliente.

Hay que decidir el modelo de datos de la consulta, el versionado de las plantillas, el
lugar del odontograma, cómo conviven varios expedientes de un mismo paciente y si se cifra el
contenido clínico.

## Decisión

### 1. Campos comunes en tablas; lo propio de cada especialidad en JSON validado por plantilla

La consulta (`encounters`) tiene **columnas fijas** para lo que toda especialidad comparte y la
NOM-004 exige, y **una respuesta JSON** (`form_responses.data`, `jsonb`) para lo propio de la
especialidad, validada contra la versión de plantilla con que se capturó.

| Dato | Dónde | Por qué relacional |
|---|---|---|
| Paciente, profesional, cita, sucursal, especialidad, estado, fechas, firma | `encounters` | Relaciones, permisos, agenda, reportes |
| Motivo de consulta, padecimiento actual, plan / indicaciones | `encounters` (texto) | Contenido mínimo de la nota de evolución en cualquier especialidad |
| Signos vitales y somatometría (peso, talla, TA, FC, FR, temperatura, SpO₂, glucosa) | `vital_signs` (una fila por medición) | Rangos con `CHECK`, gráficas de evolución, IMC calculado, curvas de crecimiento en pediatría, los puede tomar Enfermería antes de la consulta |
| Diagnósticos | `encounter_diagnoses` (código CIE-10 opcional + texto, principal o secundario) | Catálogo oficial, reportes por diagnóstico, recetas |
| Lo propio de la especialidad (composición corporal, escalas, evaluación de movilidad…) | `form_responses.data` | Cambia por especialidad y por clínica |
| Antecedentes, alergias, medicamentos actuales | Ficha del paciente (tarea 7) | Son del paciente, no de una consulta ni de una especialidad |

La **definición** del formulario es un JSON con un formato propio y pequeño, descrito con Zod en
`@medicalos/validations`:

```jsonc
{
  "sections": [
    {
      "title": "Composición corporal",
      "fields": [
        { "key": "body_fat_pct",   "type": "number", "label": "Grasa corporal", "unit": "%", "min": 2, "max": 70 },
        { "key": "muscle_mass_kg", "type": "number", "label": "Masa muscular", "unit": "kg" },
        { "key": "waist_cm",       "type": "number", "label": "Cintura", "unit": "cm" },
        { "key": "activity_level", "type": "select", "label": "Actividad física",
          "options": ["sedentario", "ligera", "moderada", "intensa"] }
      ]
    }
  ]
}
```

Tipos iniciales: `text`, `textarea`, `number` (unidad, mín., máx.), `boolean`, `date`, `select`,
`multiselect`, `scale` (p. ej. dolor 0–10) y `component` (ver punto 3). Una función compartida
convierte una versión de plantilla en un esquema Zod, así web y API validan la respuesta con la
misma regla, como el resto de formularios.

**Plantillas base.** MedicalOS trae plantillas de fábrica (medicina general, nutrición, psicología,
odontología, pediatría, ginecología, fisioterapia) definidas en código y versionadas en el repo. Al
dar de alta una clínica se copian a su schema como versión 1. La clínica las usa tal cual o las
edita, lo que crea versiones propias. No hay plantillas compartidas en `public`.

### 2. Versiones inmutables; cada respuesta apunta a la versión con que se capturó

- `form_templates` es la plantilla (nombre, especialidad, activa, versión vigente).
  `form_template_versions` guarda cada versión: número, definición JSON, quién y cuándo la publicó.
- **Una versión publicada no cambia.** Un trigger rechaza `UPDATE` de la definición y `DELETE` de
  versiones publicadas, igual que en `audit_logs`. Editar un formulario crea un borrador
  `v(n+1)`; al publicarlo pasa a ser la vigente para consultas **nuevas**.
- `form_responses.form_version_id` apunta a la versión exacta (`onDelete: Restrict`). Para mostrar
  una consulta antigua se usa esa versión, no la vigente: los campos que se quitaron después se
  siguen viendo con su etiqueta original.
- Una consulta en borrador se queda con la versión con que empezó, aunque se publique otra mientras
  tanto.
- **Las claves (`key`) son estables.** Al publicar, la API rechaza reutilizar una clave que ya
  existió en la plantilla con otro tipo o unidad. Así "peso de grasa corporal" significa lo mismo en
  todas las versiones y las gráficas de evolución pueden leer la misma clave a lo largo del tiempo.
  Cambiar el significado de un campo es crear una clave nueva.
- **Firmar** la consulta (`signed_at`, `signed_by`) congela la nota y su respuesta. Las
  correcciones van en `encounter_addenda` (texto y, si aplica, cambios de campos con su versión),
  con autor, fecha y motivo; el original no se toca.

### 3. El odontograma es un componente propio con su modelo de datos

El odontograma no se guarda en el JSON del formulario. Tiene sus tablas:

- `dental_chart_entries`: un registro **append-only** por hallazgo o tratamiento: apartado del
  paciente, consulta en la que se registró, pieza en notación FDI (`CHECK` sobre 11–48 permanentes y
  51–85 temporales), superficie opcional (mesial, distal, oclusal/incisal, vestibular,
  lingual/palatina), condición de un catálogo (caries, obturación, corona, endodoncia, ausente,
  implante, extracción indicada…), estado (`EXISTING`, `PLANNED`, `DONE`) y nota.
- El **odontograma actual** es el último estado de cada pieza y superficie (una vista o consulta
  sobre las entradas). El odontograma de una fecha pasada se reconstruye con las entradas hasta esa
  fecha.
- Los tratamientos `PLANNED` son la base del
  [presupuesto](../arquitectura/modelo-de-datos.md#quotes-quote_items-y-quote_item_entries) por pieza, ligado a `services`.
  Falta ligarlo a cobros.

> **Al construirlo (2026-12-28)** cambiaron dos cosas. Los registros son del **paciente**, no del apartado: ortodoncia y
> endodoncia ven la misma boca. Y «el último estado» no bastaba, porque una pieza tiene varias cosas a la vez (endodoncia
> y corona): cada registro sigue vigente hasta que se **cierra**, solo o porque otro lo reemplaza. No se edita y su
> historia se conserva. El componente se muestra en toda consulta de una especialidad dental, sin campo en el formulario.
> Detalle en el [modelo de datos](../arquitectura/modelo-de-datos.md#dental_chart_entries).

El formulario dental conserva lo demás (anamnesis, higiene, notas) como cualquier especialidad e
incluye un campo `{ "type": "component", "component": "odontogram" }` que indica **dónde** se
muestra el componente, sin guardar sus datos. El mismo mecanismo sirve para otros componentes
especiales que lleguen después (mapa corporal de dermatología, curvas de crecimiento de pediatría a
partir de `vital_signs`), cada uno con su modelo y registrado en una lista cerrada en código.

### 4. Un expediente por paciente, con un apartado por especialidad

- El **expediente** es único por paciente y clínica (NOM-004): la ficha del paciente (datos
  personales, antecedentes, alergias) más todos sus apartados. No se duplican datos personales.
- `patient_specialty_records` es el **apartado** de una especialidad: `patient_id` +
  `specialty_id`, único por par. Se abre solo con la primera consulta de esa especialidad y guarda
  lo que es del seguimiento en esa especialidad (fecha de apertura, profesional responsable,
  estado activo o cerrado, objetivos del tratamiento).
- Cada consulta pertenece a un apartado. Un paciente que va a medicina general y a nutrición tiene
  un expediente, dos apartados y sus consultas en cada uno; la línea de tiempo del expediente las
  muestra juntas.
- Para que esto funcione la especialidad deja de ser texto libre: nueva tabla `specialties` por
  clínica (sembrada con el catálogo base) y `providers.specialty_id`, llenado en la migración a
  partir del texto actual. `providers.specialty` se conserva mientras se migra la web.
- **Lectura por apartado.** La API autoriza por apartado, no solo por rol. Una especialidad marcada
  `confidential` (por defecto psicología) solo la leen los profesionales de esa especialidad. **El
  administrador de la clínica tampoco la lee**, salvo que él mismo sea profesional de esa
  especialidad. El resto del personal ve que el apartado existe (fecha y profesional), no su
  contenido. Es el primer permiso más fino que el rol, pendiente en
  [autenticación y permisos](../arquitectura/autenticacion-y-permisos.md).
- **Una plantilla activa por especialidad** en el MVP. `form_templates` ya permite varias
  ("primera vez", "seguimiento"); habilitarlas después es cambio de interfaz, no de modelo.

### 5. Cifrado: en tránsito y en reposo, no a nivel de campo

Revisión de la normativa (no es opinión legal; ver [normativa](../cumplimiento/normativa.md)):

| Norma | Qué dice sobre cifrado |
|---|---|
| NOM-024-SSA3-2012 | Pide un sistema de gestión de seguridad que asegure confidencialidad, integridad, disponibilidad, trazabilidad y no repudio (6.6.1), autenticación (6.6.3), roles (6.6.4), firma electrónica avanzada del profesional (6.6.2) y documentos "estructurados e inalterables" (6.3.4). Exige **cifrado solo para el intercambio** de información entre prestadores (6.6.5). No exige cifrar los datos almacenados. |
| NOM-004-SSA3-2012 | Confidencialidad del expediente y conservación de 5 años. No menciona cifrado. |
| LFPDPPP (DOF 20-03-2025) | Medidas de seguridad administrativas, técnicas y físicas proporcionales al riesgo, las consecuencias para el titular, la **sensibilidad de los datos** y el desarrollo tecnológico (art. 18). No menciona cifrado. |

Ninguna norma obliga a cifrar campos en la aplicación. Lo que sí piden es seguridad proporcional a
datos sensibles, y con datos de salud el estándar razonable es:

- **Obligatorio:** TLS en todo el tráfico; cifrado en reposo de la base, de sus respaldos y del
  almacenamiento de archivos (R2); requisito al elegir proveedor en
  [0005](0005-infraestructura-de-despliegue.md).
- **No en este diseño:** cifrado a nivel de aplicación de `jsonb`, signos vitales o diagnósticos.
  Impediría validar, buscar, graficar y reportar, que es para lo que existen los campos
  estructurados.
- La integridad que pide la NOM-024 la dan las versiones inmutables, la firma de la nota, las
  adendas y la bitácora append-only, no el cifrado.
- **Para después, en su propio ADR:** cifrar con una llave por clínica el texto libre de las
  especialidades confidenciales. Protegería esas notas incluso frente a quien tenga acceso directo a
  la base (MedicalOS es encargado del tratamiento), a costa de no poder buscar en ellas. Conviene
  decidirlo junto con la firma electrónica avanzada, porque ambos necesitan gestión de llaves.

```mermaid
erDiagram
  patients ||--o{ patient_specialty_records : "tiene apartados"
  specialties ||--o{ patient_specialty_records : "de"
  specialties ||--o{ providers : "ejerce"
  specialties ||--o{ form_templates : "usa"
  form_templates ||--o{ form_template_versions : "versiones"
  patient_specialty_records ||--o{ encounters : "consultas"
  appointments |o--o| encounters : "se atiende en"
  providers ||--o{ encounters : "atiende y firma"
  encounters ||--o{ vital_signs : "mide"
  encounters ||--o{ encounter_diagnoses : "diagnostica"
  encounters ||--o| form_responses : "captura"
  form_template_versions ||--o{ form_responses : "valida"
  encounters ||--o{ encounter_addenda : "se corrige con"
  patient_specialty_records ||--o{ dental_chart_entries : "odontograma"
  encounters ||--o{ dental_chart_entries : "registra"

  specialties { uuid id string name bool confidential bool is_active }
  patient_specialty_records { uuid id uuid patient_id uuid specialty_id uuid primary_provider_id enum status }
  form_templates { uuid id uuid specialty_id string name uuid current_version_id bool is_active }
  form_template_versions { uuid id uuid template_id int version jsonb definition timestamptz published_at }
  encounters { uuid id uuid specialty_record_id uuid appointment_id uuid provider_id text reason text plan enum status timestamptz signed_at }
  vital_signs { uuid id uuid encounter_id decimal weight_kg decimal height_cm smallint systolic smallint diastolic timestamptz measured_at }
  encounter_diagnoses { uuid id uuid encounter_id string cie10_code string description bool is_primary }
  form_responses { uuid id uuid encounter_id uuid form_version_id jsonb data }
  encounter_addenda { uuid id uuid encounter_id uuid author_id text reason jsonb changes timestamptz created_at }
  dental_chart_entries { uuid id uuid specialty_record_id uuid encounter_id smallint tooth enum surface string condition enum status }
```

Los nombres y columnas son orientativos; el detalle final se fija en la migración de la tarea 8.

## Alternativas consideradas

### Modelo de datos

- **Todo relacional: columnas o tablas por especialidad** (`nutrition_measurements`,
  `psychology_sessions`…). Consultas y reportes simples y tipados, pero cada campo nuevo es una
  migración en todas las clínicas y ninguna clínica puede personalizar su formulario. Contradice el
  diferenciador de producto.
- **EAV** (una fila por campo y valor). Flexible y consultable con SQL, pero leer una consulta son
  decenas de filas, los tipos se pierden (todo es texto) y las validaciones se dispersan. Peor que
  `jsonb` en Postgres 16 en casi todo.
- **Todo en JSON**, incluidos signos vitales y diagnósticos. Máxima flexibilidad, pero lo que la
  NOM-004 exige y lo que alimenta reportes, recetas y gráficas quedaría sin `CHECK`, sin catálogo y
  con claves distintas por clínica.
- **JSON Schema + UI Schema estándar** (JSON Forms, RJSF) en lugar de un formato propio. Más
  expresivo y con librerías listas, pero son dos documentos por formulario, difíciles de editar desde
  una pantalla de configuración, y no encaja con la validación Zod compartida. El formato propio es
  pequeño a propósito; si crece demasiado, se puede exportar a JSON Schema.

### Versionado

- **Editar la plantilla en su lugar.** Lo más simple, pero las consultas viejas se mostrarían con
  campos que ya no tienen o perderían etiquetas. Rompe la trazabilidad que pide la NOM-004.
- **Copiar la definición completa dentro de cada respuesta.** Cada consulta es autosuficiente, pero
  duplica la definición miles de veces y no deja saber qué consultas usaron qué versión. Con
  versiones inmutables y llave foránea se obtiene lo mismo sin duplicar.
- **Migrar las respuestas al publicar una versión nueva.** Reescribe datos clínicos firmados; no es
  aceptable.

### Odontograma

- **Un formulario más** (campo `odontogram` cuyo valor es el JSON de las 32 piezas en cada
  consulta). Un solo mecanismo y menos tablas, pero cada consulta guarda una foto completa de la
  boca, no hay historial por pieza sin recorrer todos los JSON, y no se puede ligar un tratamiento
  planificado de una pieza con su presupuesto y su cobro. El odontograma es un estado que evoluciona
  entre consultas, no una captura por consulta.
- **Una tabla con el estado actual por pieza** (actualizable). Lectura más directa, pero pierde el
  historial que la NOM-004 pide conservar. Con entradas append-only el estado actual sale de una
  consulta y la historia no se pierde.

### Varios expedientes por paciente

- **Un solo expediente sin apartados**, con la especialidad como etiqueta de cada consulta. Menos
  tablas, pero no hay dónde guardar el seguimiento por especialidad (responsable, objetivos, estado)
  ni sobre qué aplicar permisos de lectura como los de psicología.
- **Un paciente por especialidad** (duplicar la ficha). Es lo que el alcance pide evitar: datos
  personales capturados dos veces, CURP duplicada y ARCO que tiene que buscar en varios registros.
- **Un expediente por profesional.** Se rompe cuando el paciente cambia de médico dentro de la misma
  especialidad, y la NOM-004 habla del expediente del establecimiento, no del médico.

## Consecuencias

- Una clínica puede adaptar sus formularios sin migraciones ni desarrollo, y las consultas antiguas
  se siguen leyendo exactamente como se capturaron.
- Lo que la norma exige y lo que alimenta reportes (signos vitales, diagnósticos, firma) queda en
  columnas con restricciones en la base. Lo flexible queda validado en la API con la versión de la
  plantilla, pero **la base no conoce su forma**: un script que escriba directo en `form_responses`
  puede guardar datos inválidos. Toda escritura pasa por la API.
- Reportes sobre campos de formulario (p. ej. evolución de grasa corporal) se hacen con operadores
  `jsonb` sobre claves estables. Si alguno se vuelve frecuente o lento, se agrega un índice de
  expresión o se promueve el campo a columna o a `vital_signs`, con backfill.
- Hay que construir y mantener un renderizador de formularios en la web y un editor de plantillas
  para el administrador. El editor puede esperar: las plantillas base cubren el MVP y la edición
  puede salir después sin cambiar el modelo.
- Las plantillas base viven en código; mejorarlas para clínicas existentes es publicar una versión
  nueva en cada schema con un script, no editar la v1. Una clínica que ya personalizó su plantilla
  no la recibe automáticamente.
- El odontograma necesita su propio componente, catálogo de condiciones y endpoints. Es más trabajo
  que un campo más, pero deja listo el presupuesto por pieza.
- `specialties` reemplaza el texto libre de `providers.specialty`: migración con backfill y cambio en
  web, API y tipos. Un profesional con dos especialidades (general y nutrición) no cabe con una sola
  `specialty_id`; si aparece el caso, se pasa a una tabla `provider_specialties`.
- **Auditoría.** Leer un apartado o una consulta y escribir en cualquiera de estas tablas lleva
  `@Audit()`. En `changes` van las claves de los campos modificados, nunca sus valores, también para
  el JSON del formulario.
- **ARCO.** El acceso tiene que incluir los apartados y respuestas de formulario, mostrados con su
  versión. La rectificación de una nota firmada es una adenda. Hoy las solicitudes ARCO las atiende
  solo el administrador, que no puede leer los apartados confidenciales: la copia de esos apartados
  la tendrá que generar un profesional de la especialidad.
- El rol Enfermería podrá capturar signos vitales sin acceso al resto de la consulta; hay que
  reflejarlo en la [matriz de permisos](../arquitectura/autenticacion-y-permisos.md#matriz-de-permisos-por-endpoint).

## Pendiente

- Validar con un especialista en protección de datos el punto 5 (cifrado), como el resto de la
  [normativa](../cumplimiento/normativa.md).
