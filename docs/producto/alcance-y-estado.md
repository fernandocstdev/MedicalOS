# Alcance y estado

MedicalOS es un SaaS para administrar consultorios y clínicas de cualquier especialidad (medicina
general, pediatría, odontología, ginecología, psicología, nutrición…) desde una sola plataforma.
El objetivo es digitalizar la operación completa: menos procesos manuales, información médica y
administrativa centralizada, mejor atención al paciente.

## Características transversales

| Característica | Estado | Cómo está resuelta |
|---|---|---|
| Multiempresa (varias clínicas por instalación) | Hecho | Un schema de Postgres por clínica. Ver [multi-tenancy](../arquitectura/multi-tenancy.md) |
| Multiusuario | Hecho | Usuarios en Clerk, vinculados a `users` del schema de cada clínica |
| Multirol | Hecho | Administrador, Médico, Recepción, Asistente y Contador |
| Seguridad por roles y permisos | Parcial | `@Roles()` por endpoint. Aún no hay permisos finos ni pantalla para gestionarlos |
| Multiespecialidad | Parcial | `providers.specialty` es texto libre; no hay plantillas por especialidad |
| Trazabilidad de cambios | Hecho | Bitácora append-only. Ver [auditoría](../arquitectura/auditoria.md) |
| Protección de datos de pacientes | Parcial | Consentimiento, borrado lógico, bitácora. Ver [normativa](../cumplimiento/normativa.md) |
| Responsive (PC, tablet, móvil) | Hecho en lo construido | Tailwind v4 + shadcn/ui |
| Sucursales y consultorios | Pendiente | No hay modelo de datos todavía |

## Módulos

Estado al 7 de diciembre de 2026.

| # | Módulo | Estado | Qué hay |
|---|---|---|---|
| 1 | Dashboard administrativo | Inicial | Inicio con saludo, rol, accesos rápidos y aviso de solicitudes ARCO vencidas o por vencer (admin) |
| 2 | Gestión de pacientes | **Hecho** | API y pantallas: lista con búsqueda, alta, ficha, edición, baja lógica, oposición a recordatorios y copia de sus datos (derecho de acceso) |
| 3 | Agenda médica | Hecho | Médicos, horario semanal, bloqueos y espacios libres; calendario por día y semana (uno o todos los médicos); agendar sin empalmes; ciclo de la cita (confirmar, en consulta, completar, cancelar, no asistió) y citas en la ficha del paciente. Falta reprogramar y los recordatorios (Notificaciones) |
| 4 | Consultas médicas | Pendiente | — |
| 5 | Expediente clínico | Pendiente (v2) | Notas SOAP y adjuntos planeados para v2 |
| 6 | Recetas | Pendiente | — |
| 7 | Estudios clínicos | Pendiente | — |
| 8 | Pagos y facturación | Modelo de datos | Tabla `payments` (efectivo, transferencia, tarjeta). Sin CFDI |
| 9 | Reportes | Pendiente | — |
| 10 | Configuración del sistema | Inicial | Aviso de privacidad (datos del responsable) y solicitudes ARCO. Zona horaria y plan siguen sin pantalla |
| 11 | Usuarios y permisos | Parcial | RBAC en la API; el admin se crea con un script. Sin pantalla de usuarios |
| 12 | Notificaciones | Pendiente | Variables de Resend y Twilio reservadas; Redis en docker-compose |

Otros requerimientos del alcance que aún no tienen módulo: recordatorios automáticos de citas
(dependen de Notificaciones), almacenamiento de documentos e imágenes (variables de Cloudflare R2
reservadas) y la supresión de expedientes al cumplir la retención de 5 años (política decidida en
[normativa](../cumplimiento/normativa.md#retención-de-5-años-pendiente)).

## Planes de suscripción

Los límites viven en [`PLAN_LIMITS`](../../packages/@medicalos/types/src/index.ts) y la API los aplica
al crear registros.

| Plan | Médicos | Pacientes activos |
|---|---|---|
| `STARTER` | 1 | 200 |
| `CLINICA` | 3 | 800 |
| `PRO` | 10 | Sin límite |

Se aplican los límites de pacientes y de médicos (perfiles en `providers`). El cobro de la suscripción (Stripe) está reservado en el
esquema (`stripe_customer_id`, `stripe_subscription_id`) pero no implementado.

## Pendiente de documentar

- Roadmap por fases con fechas.

Algunos commits antiguos citan secciones de un documento de arquitectura ("§5.5", "§8.1") que no se
conservó. La referencia vigente es [`docs/arquitectura/`](../arquitectura/vision-general.md).
