# Alcance y estado

MedicalOS es un SaaS para administrar consultorios y clínicas de cualquier especialidad (medicina
general, nutrición, fisioterapia, odontología, psicología, dermatología…) desde una sola plataforma:
desde que el paciente agenda una cita hasta que recibe sus indicaciones, paga y continúa su
seguimiento.

El alcance sigue la propuesta funcional de 17 puntos (diciembre de 2026). Este documento la resume
punto por punto y marca qué está construido. **Estado al 8 de diciembre de 2026.**

Leyenda: **Hecho** · **Parcial** (hay una parte usable) · **Inicial** (solo lo mínimo) ·
**Pendiente**.

## Visión

No es solo un sistema de expedientes: es la operación completa de la clínica. Tres diferenciadores:

1. **Multiespecialidad.** Un solo sistema que se adapta a distintos profesionales y tipos de atención.
2. **Personalización.** Cada clínica configura formularios, documentos, servicios y procesos sin
   desarrollos a medida.
3. **Gestión integral.** Agenda, paciente, consulta, expediente, documentos, cobro y seguimiento en un
   flujo coherente.

Principios de producto:

- Diseñar primero los procesos comunes y extenderlos con configuración.
- Experiencia sencilla para recepción y profesionales; no capturar dos veces lo mismo.
- Seguridad, privacidad, trazabilidad y disponibilidad primero.
- Módulos activables, para que una clínica pequeña no cargue con lo que no usa.
- Validar cada etapa con clínicas piloto de dos o tres especialidades distintas.
- APIs reutilizables para el portal del paciente y futuras apps móviles.

## Características transversales

| Característica | Estado | Cómo está resuelta |
|---|---|---|
| Multiempresa (varias clínicas por instalación) | Hecho | Un schema de Postgres por clínica. Ver [multi-tenancy](../arquitectura/multi-tenancy.md) |
| Multiusuario | Hecho | Usuarios en Clerk, vinculados a `users` del schema de cada clínica |
| Multirol | Hecho | Administrador, Médico, Recepción, Asistente y Contador. Falta Enfermero |
| Seguridad por roles y permisos | Parcial | `@Roles()` por endpoint. Sin permisos por sucursal o expediente ni pantalla para gestionarlos |
| Multiespecialidad | Parcial | Formularios de fábrica de medicina general, nutrición, psicología, fisioterapia y odontología, y editor por clínica; faltan los de fábrica de las demás |
| Sucursales y consultorios | Hecho | Configuración, turnos por sucursal y consultorio, filtro y vista por consultorio en la agenda |
| Módulos activables por plan | Parcial | `PLAN_LIMITS` limita médicos y sucursales; no activa ni desactiva módulos |
| Trazabilidad de cambios | Hecho | Bitácora append-only. Ver [auditoría](../arquitectura/auditoria.md) |
| Protección de datos de pacientes | Parcial | Ver [punto 13](#13-seguridad-y-cumplimiento-normativo--parcial) y [normativa](../cumplimiento/normativa.md) |
| Soporte | Hecho | Preguntas frecuentes por rol, con buscador, y correo de contacto (`SUPPORT_EMAIL`) |
| Responsive (PC, tablet, móvil) | Hecho en lo construido | Tailwind v4 + shadcn/ui |

## Funcionalidades por punto

### 1. Dashboard (Inicio) — Hecho

- Hecho: inicio según el rol, con sus dos accesos rápidos.
  - Quien usa la agenda: citas de hoy (atendidas, por atender y sin asistir), el paciente que sigue, lo que falta por
    atender y, si queda poco, lo de los siguientes 7 días. El médico, solo lo suyo. Se actualiza solo cada dos minutos.
  - Al elegir una cita se ven su motivo, médico y teléfono, y, a petición de quien puede verlos, edad, alergias,
    enfermedades y medicamentos. Esa consulta queda en la bitácora.
  - Médico: iniciar consulta, consultas por firmar, estudios pendientes, expedientes recientes y quién espera.
  - Recepción: quién espera y desde cuándo, lo cobrado en la caja abierta, las citas por confirmar con su teléfono
    y las cuentas por cobrar.
  - Contador: cobrado hoy, en la semana y en el mes, por día y por forma de pago en los últimos 30 días, y saldos.
  - Administrador: cobrado y citas por día y asistencia de los últimos 30 días, cuentas por cobrar, cajas abiertas y
    aviso de solicitudes ARCO. Las horas con más citas y las citas por profesional están en Reportes > Actividad.

### 2. Gestión de pacientes — Parcial

- Hecho:
  - Ficha única por clínica con número de expediente: nombre, fecha de nacimiento (edad calculada, en meses para los
    más pequeños), sexo, CURP, teléfono, correo, domicilio, ocupación, estado civil y contacto de emergencia.
  - Aviso al registrar si ya hay un paciente parecido (nombre, fecha de nacimiento o teléfono).
  - Información médica general: tipo de sangre, alergias, medicamentos actuales, antecedentes familiares y
    personales, cirugías, hábitos, gineco-obstétricos y observaciones.
  - Búsqueda por nombre, teléfono, correo, CURP o número de expediente; filtros por etiqueta, sexo y fecha de registro.
  - Etiquetas personalizadas por clínica, cada una con su color, a la vista en la lista y en la ficha.
  - Alta, edición y baja lógica.
  - Fotografía del paciente, también en la lista.
  - Estatus en la lista (activo, nuevo o inactivo), calculado con sus visitas y citas.
  - Archivos adjuntos en PDF o imagen (estudios, consentimientos firmados, identificaciones…), con los clínicos
    visibles solo para el personal médico ([detalle](../arquitectura/archivos.md)).
  - Historial de citas, consultas, documentos emitidos, cobros y pagos en la ficha.
  - Varios expedientes por especialidad para un mismo paciente, sin duplicar sus datos personales.
  - Consentimiento del aviso de privacidad, oposición a recordatorios y copia de sus datos
    (derecho de acceso).
  - Historial de cambios visible: quién cambió qué, y versiones anteriores de los antecedentes. Además, el
    administrador consulta quién vio o cambió la ficha (sin los valores).
- Falta:
  - Reactivar a un paciente dado de baja.

### 3. Expediente clínico electrónico — Parcial

Un expediente general más apartados por especialidad.

- Expediente general: historia clínica, antecedentes heredofamiliares, personales patológicos y no
  patológicos, padecimiento actual, alergias, exploración física, signos vitales, diagnósticos,
  tratamientos, medicamentos, estudios de laboratorio, archivos adjuntos y notas de evolución.
- Por especialidad:

| Especialidad | Lo propio |
|---|---|
| Medicina general | Diagnósticos, recetas, signos vitales, tratamientos y seguimiento |
| Nutrición | Peso, talla, IMC, grasa corporal, masa muscular, medidas, planes alimenticios y evolución |
| Fisioterapia | Evaluación física, movilidad, dolor, lesiones, ejercicios y sesiones |
| Odontología | **Odontograma** (componente propio, no un formulario), tratamientos por pieza, radiografías y presupuestos |
| Psicología | Evaluaciones, sesiones, notas de seguimiento y escalas |
| Dermatología | Registro de lesiones con fotografías, diagnósticos y tratamientos |

- Formularios personalizados por clínica (ver [modelo híbrido](#modelo-de-datos-híbrido)).
- Una nota finalizada no se edita: se corrige con adendas que conservan el original, autor, fecha y
  motivo.

### 4. Gestión de consultas — Parcial

Flujo: agenda la cita → recepción marca la llegada (en espera) → el profesional inicia la consulta →
captura la información clínica, el diagnóstico o evaluación y el tratamiento o plan de seguimiento →
finaliza → programa la siguiente cita si corresponde. Cada consulta queda en el historial del paciente.

- Hecho: consulta desde la cita o sin cita, signos vitales (también Enfermería), nota de evolución,
  diagnósticos, firma y adendas; historial en la ficha del paciente. Fotografías, radiografías y estudios dentro de la
  consulta, reservados si es confidencial ([detalle](../arquitectura/archivos.md#de-una-consulta)).
- Hecho: completar la consulta, que dice qué falta y la firma, o cancelarla mientras es borrador. La cancelada se conserva
  fuera del expediente y la cita queda lista para atenderse de nuevo.
- Hecho: gráficas de evolución en la ficha con los signos vitales, el IMC y los números y escalas de cada formulario,
  también los que agrega la clínica. Aparece lo que se midió al menos dos veces; el IMC, si se tomaron peso y talla juntos.
- Hecho: al escribir un diagnóstico se sugieren los que ese médico más usa, con su código. Firmada la consulta, se agenda la
  siguiente cita con el paciente, el médico y el servicio ya puestos.
- Hecho: plantillas de nota de cada médico y traer lo que se elija de la consulta anterior del mismo apartado. No se copian
  los datos del formulario de la especialidad ni los signos vitales: son de cada día.

### 5. Agenda y gestión de citas — Parcial

- Hecho:
  - Vistas por día y mes, de un médico o de todos, y por semana (la inicial), de un médico.
  - Al elegir una cita, su detalle y sus acciones se abren en un panel a la derecha, sin salir de la agenda.
  - En escritorio, un mes para saltar de fecha y las siguientes citas por atender.
  - Horario semanal por médico (turnos partidos), bloqueos y días no disponibles.
  - Espacios libres según la duración de consulta del médico; agendar sin empalmes (también si dos
    personas agendan a la vez).
  - Estados: pendiente de confirmación, confirmada, en espera (el paciente llegó, con hora de
    llegada), en consulta, finalizada, cancelada (con motivo) y no asistió.
  - Sucursal y consultorio por turno del médico; la cita los hereda. Filtro por sucursal y vista
    del día por consultorio; dos médicos no pueden ocupar el mismo consultorio a la misma hora.
  - Servicio opcional al agendar: la cita dura lo que dura el servicio.
  - Recordatorios por correo 24 o 48 horas antes, que activa cada clínica ([detalle](../arquitectura/recordatorios.md)).
  - Editar y reprogramar (horario, médico, servicio y motivo) antes de que llegue el paciente.
- Falta:
  - Reprogramar arrastrando la cita en el calendario.
  - Citas recurrentes y lista de espera.
  - Automatizaciones: recordatorios por WhatsApp, página pública de reservaciones y avisos internos cuando se libera
    un horario.

### 6. Recetas, indicaciones y documentos — Parcial

- Hecho: recetas, órdenes de estudios, indicaciones, certificados y constancias de reposo y de asistencia,
  emitidos desde la consulta, con folio, cancelación e historial. El PDF se guarda desde la impresión.
  Llevan el logotipo de la clínica.
- Hecho: consentimientos informados a partir de los textos de la clínica, con aviso mientras falta el archivo firmado.
- Hecho: hoja imprimible de la consulta firmada, con sus adendas, y resumen clínico que parte de lo que ya está en el
  expediente de la especialidad.
- Hecho: seguimiento de las órdenes de estudios. Cada estudio queda pendiente hasta ligarle su resultado o marcar que ya no
  se espera; el médico ve los suyos en el inicio, en "Estudios pendientes" y al atender al paciente.
- Falta: plantillas propias de los demás documentos, planes alimenticios y rutinas.
- Alcance completo: recetas, órdenes de laboratorio y estudios, certificados médicos, incapacidades,
  constancias de asistencia, planes alimenticios, rutinas de ejercicios, indicaciones
  postoperatorias y resúmenes de consulta.
- Generados desde la consulta, sin volver a capturar datos: PDF con plantillas personalizables,
  logotipo, datos y cédula del profesional, firma e historial de documentos generados.

### 7. Gestión administrativa y financiera — Parcial

- Hecho:
  - Cobros de una cita o un paciente: pagos parciales, descuentos, reembolsos, cancelación, recibo
    imprimible y cuentas por cobrar.
  - Presupuestos dentales a partir de lo planeado en el odontograma, con folio, vigencia, hoja imprimible y respuesta
    del paciente. Lo aceptado se cobra completo o en partes.
  - Caja por sucursal: apertura, entradas y salidas de efectivo, corte e historial.
  - Catálogo de servicios con precio y duración.
- Falta:
  - Saldo a favor: un anticipo se registra hoy como pago parcial de un cobro.
  - Servicios: paquetes de sesiones, promociones y tarifas por profesional.
  - Facturación (módulo opcional): RFC, razón social, régimen fiscal, uso de CFDI y emisión de
    CFDI 4.0 con un PAC.

### 8. Profesionales y personal — Parcial

- Hecho:
  - Perfil de médico con especialidad, cédula profesional, duración de consulta y horario; alta de
    médicos por el administrador.
  - Usuarios: invitar por correo con un rol, reenviar o cancelar la invitación, cambiar el rol,
    desactivar y reactivar (Configuración → Usuarios).
  - Rol Enfermería (por ahora con el acceso de Asistente).
- Falta:
  - Fotografía, consultorios asignados, servicios y tarifas en el perfil.
  - Asignar pacientes a profesionales, estadísticas por profesional y comisiones.

### 9. Inventario e insumos — Pendiente

Módulo activable: catálogo y existencias, entradas, salidas y ajustes, proveedores y costos, alertas
de stock mínimo, lotes y caducidades, e historial de movimientos.

### 10. Portal del paciente — Pendiente

- Hecho: página pública del aviso de privacidad de cada clínica.
- Falta: registro e inicio de sesión del paciente (aparte del personal); ver, agendar, cancelar y
  reprogramar citas; historial de consultas y documentos compartidos; descargar recetas e
  indicaciones; resultados de estudios autorizados; pagos y comprobantes; actualizar sus datos y
  recibir notificaciones. Una app móvil puede venir después reutilizando la misma API.

### 11. Reportes y estadísticas — Parcial

- Hecho: ingresos (por forma de pago, profesional, servicio y concepto) y actividad (citas, consultas, pacientes y
  diagnósticos), por periodo y agrupados por día, semana o mes. Se imprimen o guardan en PDF y se descargan en Excel; los pagos,
  uno por uno, en CSV.
- Falta: gastos y utilidad, tasas comparadas, tratamientos y seguimiento de pacientes. Alcance completo:
- Operativos: consultas por periodo, pacientes nuevos y recurrentes, cancelaciones, inasistencias,
  consultas por profesional y servicios más solicitados.
- Financieros: ingresos por periodo, profesional y servicio; pagos pendientes; gastos y utilidad
  estimada.
- Clínicos: evolución de pacientes, consultas por diagnóstico, tratamientos y seguimiento.
- Exportación a Excel y PDF respetando los permisos sobre información clínica.

### 12. Configuración de la clínica — Inicial

- Hecho:
  - Datos del responsable para el aviso de privacidad (razón social, domicilio, correo y teléfono).
  - Sucursales (nombre, domicilio, teléfono) y sus consultorios; alta, edición y desactivación.
  - Catálogo de servicios y tipos de consulta con duración, precio y médicos que los ofrecen.
  - Recordatorios de citas: activarlos y elegir la anticipación.
  - Formularios de consulta por especialidad: ver, cambiar sus campos, crear los que faltan o dejar de usarlos.
  - Textos de consentimiento informado.
  - Logotipo de los documentos impresos, con vista previa ([detalle](../arquitectura/archivos.md#logotipo-de-la-clínica)).
  - Apariencia: modo claro, oscuro o el del sistema, por persona y navegador (cualquier rol).
  - Asistente de configuración inicial y lista "Primeros pasos" ([detalle](../arquitectura/registro-de-clinicas.md#configuración-inicial)).
  - Zona horaria: se elige en el asistente, antes de tener citas.
- Falta:
  - General: nombre comercial, datos fiscales y horarios de atención.
  - Clínica: plantillas de documentos y catálogos de diagnósticos.
  - Usuarios: permisos más finos que el rol y consultar la actividad de cada persona.

### 13. Seguridad y cumplimiento normativo — Parcial

Detalle por norma en [normativa](../cumplimiento/normativa.md).

| Medida | Estado |
|---|---|
| Autenticación segura y recuperación de contraseña | Hecho (Clerk) |
| Autenticación de dos factores | Disponible en Clerk; falta exigirla |
| Control de sesiones | Hecho (Clerk) |
| Permisos por rol | Hecho |
| Permisos granulares (sucursal, expediente) | Pendiente |
| Aislamiento entre clínicas | Hecho, con pruebas de acceso cruzado |
| Registro de auditoría y de accesos a expedientes | Hecho para pacientes, citas y solicitudes ARCO |
| Consulta de la bitácora desde la app | Hecho, solo administradores |
| Límites de uso por minuto | Hecho |
| Aviso de privacidad y consentimiento | Hecho (plantilla; falta revisión legal) |
| Solicitudes de derechos ARCO | Hecho |
| Consentimientos informados clínicos | Hecho: textos de la clínica, emisión desde la consulta y archivo firmado; falta la firma en pantalla |
| Adendas en notas finalizadas | Hecho |
| Archivos con acceso controlado y enlaces temporales | Hecho ([detalle](../arquitectura/archivos.md)) |
| Cifrado en tránsito y en reposo, cifrado de archivos | Depende del despliegue; pendiente |
| Copias de seguridad y recuperación ante desastres | Pendiente |
| Conservación de 5 años (NOM-004) | Baja lógica hecha; supresión pendiente ([política](../cumplimiento/normativa.md#retención-de-5-años-pendiente)) |

### 14. Funcionalidades avanzadas — Pendiente

| Funcionalidad | Prioridad | Nota |
|---|---|---|
| Formularios dinámicos | Muy alta | Base del expediente; ver modelo híbrido |
| WhatsApp Business | Alta | API de Meta o Twilio; plantillas aprobadas por Meta y costo por conversación |
| Firma electrónica | Alta | Firma simple del profesional primero; la avanzada (e.firma) requiere validación legal |
| Portal del paciente | Alta | Punto 10 |
| Lista de espera | Alta | Punto 5 |
| Paquetes de servicios | Alta | Punto 7 |
| Multisucursal | Alta | Hecho: sucursales y consultorios; faltan permisos y reportes por sucursal |
| Telemedicina | Media | Proveedor de video (Daily, LiveKit o Twilio) |
| Inteligencia artificial | Media | Siempre como asistente que el profesional revisa; enviar datos sensibles a un proveedor debe constar en el aviso de privacidad |
| OCR | Media | Extraer datos de documentos y estudios |
| Aplicación móvil | Media | Reutiliza la API |
| Automatizaciones | Media | Acciones ante eventos del sistema |

Ideas de IA: convertir dictado en una nota estructurada, resumir el expediente, detectar pacientes
sin seguimiento y responder preguntas de gestión (consultas, ingresos, servicios).

## Arquitectura funcional

```text
SaaS
├── Administración global: clínicas, planes, suscripciones, facturación del SaaS, soporte
└── Clínica (tenant)
    ├── Configuración: sucursales, consultorios, servicios, especialidades
    ├── Usuarios y permisos
    ├── Pacientes: datos personales, antecedentes, expedientes (general y por especialidad)
    ├── Atención clínica: agenda, consultas, diagnósticos, tratamientos, seguimiento
    ├── Documentos: recetas, indicaciones, archivos
    ├── Administración: pagos, caja, servicios, inventario
    └── Reportes
```

### Modelo de datos híbrido

- Tablas relacionales para lo central: pacientes, consultas, profesionales, citas, pagos, servicios,
  diagnósticos y clínicas.
- Formularios dinámicos para lo propio de cada especialidad: definición del formulario con
  **versiones** y respuestas en JSON validadas contra la versión con la que se capturaron, para que
  cambiar un formulario no altere expedientes anteriores.
- Componentes propios donde un formulario no alcanza: odontograma por pieza y superficie, permanente y temporal, con la
  historia de cada pieza en la ficha.
- Fotografías, radiografías y documentos en almacenamiento de objetos con acceso controlado
  ([ADR 0008](../adr/0008-almacenamiento-de-archivos.md)).
- Autorización en la API en cada operación, no solo en la interfaz.

Detalle y alternativas en el [ADR 0007](../adr/0007-formularios-por-especialidad.md).

## MVP comercial

Debe permitir que una clínica registre pacientes, agende, atienda la consulta, documente, genere
documentos y cobre.

| # | Componente | Importancia | Estado |
|---|---|---|---|
| 1 | Clínicas y sucursales | Indispensable | Hecho |
| 2 | Usuarios, roles y permisos | Indispensable | Hecho: invitación, roles y desactivación; faltan permisos más finos que el rol |
| 3 | Gestión de pacientes | Indispensable | Parcial |
| 4 | Expediente clínico electrónico | Indispensable | Parcial: expediente general |
| 5 | Gestión de consultas | Indispensable | Hecho |
| 6 | Agenda y citas | Indispensable | Parcial (lo principal hecho) |
| 7 | Documentos y recetas | Indispensable | Hecho; faltan plantillas |
| 8 | Servicios y pagos | Indispensable | Hecho; falta facturación (CFDI), paquetes y promociones |
| 9 | Formularios por especialidad | Diferenciador | Parcial: de fábrica, medicina general, nutrición, psicología, fisioterapia y odontología; los demás los crea la clínica |
| 10 | Dashboard y reportes básicos | Indispensable | Hecho |

## Fases

| Fase | Módulos | Estado |
|---|---|---|
| 1 | Clínicas, usuarios, roles y permisos | Lista; falta el registro de clínicas por autoservicio (tarea 5) |
| 2 | Pacientes y expedientes clínicos | Pacientes hecho; expediente pendiente |
| 3 | Consultas y agenda | Agenda casi lista; consultas pendiente |
| 4 | Documentos y recetas | Hecho |
| 5 | Pagos y servicios | Hecho |
| 6 | Formularios personalizados | Hecho: los de fábrica de cinco especialidades y el editor por clínica |
| 7 | Reportes y estadísticas | Básicos hechos |
| 8 | Portal del paciente y WhatsApp | Pendiente |
| 9 | Inventario, IA y telemedicina | Pendiente |

## Siguientes tareas, en orden

Primero lo que cambia el modelo de datos, porque hacerlo después obliga a migrar datos reales.

1. ~~**Sucursales y consultorios**~~: hecho.
2. ~~**Servicios y tipos de consulta**~~: hecho.
3. ~~**Llegada del paciente**~~: hecho.
4. ~~**Usuarios**~~: hecho.
5. ~~**Registro de clínicas (autoservicio)**~~: hecho ([detalle](../arquitectura/registro-de-clinicas.md)).
   También el [cobro con Stripe](../arquitectura/suscripcion-y-cobro.md).
6. ~~**ADR de formularios por especialidad**~~: hecho
   ([ADR 0007](../adr/0007-formularios-por-especialidad.md)).
7. ~~**Ficha ampliada**~~: hecho. Datos personales, contacto de emergencia, antecedentes, alergias y
   medicamentos actuales, fotografía y archivos adjuntos.
8. ~~**Consultas y expediente general**~~: hecho. Notas, signos vitales, diagnósticos, firma y adendas,
   con lectura reservada en psicología. Formularios de medicina general, nutrición,
   psicología, fisioterapia y odontología, y editor por clínica. Quedan para después los de fábrica
   de otras especialidades y el catálogo CIE-10.
9. ~~**Documentos y recetas**~~: hecho. Quedan para después las plantillas.
10. ~~**Cobros y caja**~~: hecho. Quedan para después el CFDI, los paquetes, las promociones y las tarifas
    por profesional.
11. ~~**Inicio por rol y reportes básicos**~~: hecho.
12. ~~**Diseño de inicio de sesión y registro**~~: hecho. Falta el logo definitivo; mientras, la marca es la "M".

Después del MVP: notificaciones y WhatsApp, portal del paciente, formularios avanzados, inventario,
facturación CFDI, IA y telemedicina.

## Planes de suscripción

Límites y precios viven en [`PLAN_LIMITS` y `PLAN_PRICES`](../../packages/@medicalos/types/src/index.ts). Todos los planes
incluyen las mismas funciones; precios en pesos con IVA incluido (aprobados el 22 de diciembre de 2026).

| Plan | Médicos | Sucursales activas | Al mes | Al año |
|---|---|---|---|---|
| Starter (`STARTER`) | 1 | 1 | $449 | $4,490 |
| Clínica (`CLINICA`) | 5 | 2 | $1,099 | $10,990 |
| Pro (`PRO`) | 10 | Sin límite | $2,099 | $20,990 |

Pacientes, consultorios y demás usuarios no tienen límite. La API aplica los límites al crear o reactivar un médico o una
sucursal; los desactivados no cuentan. La prueba gratis usa los límites de Clínica. Cómo se cobra:
[suscripción y cobro](../arquitectura/suscripcion-y-cobro.md).

## Notas

Algunos commits antiguos citan secciones de un documento de arquitectura ("§5.5", "§8.1") que no se
conservó. La referencia vigente es [`docs/arquitectura/`](../arquitectura/vision-general.md).
