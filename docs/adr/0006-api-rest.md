# 0006. API REST con NestJS; sin tRPC

- Estado: Aceptada
- Fecha: 2026-12-08

## Contexto

El monorepo nació con un paquete `@medicalos/trpc` vacío, reservado por si la API se exponía con
tRPC. Mientras tanto, todo lo construido (pacientes, clínica, médicos, horarios, bloqueos y citas:
22 endpoints) se hizo como REST en NestJS:

- Cada ruta declara sus roles con `@Roles()` y su registro de auditoría con `@Audit()`. Los guards y
  el `AuditInterceptor` trabajan sobre controllers de Nest
  ([autenticación y permisos](../arquitectura/autenticacion-y-permisos.md),
  [auditoría](../arquitectura/auditoria.md)).
- El navegador nunca llama a la API: lo hace el servidor de Next con `apiFetch` (`server-only`), que
  adjunta el token de Clerk y el slug de la clínica.
- Web y API ya comparten tipos (`@medicalos/types`) y esquemas Zod (`@medicalos/validations`). La
  API valida con el mismo esquema que usa el formulario.

Tener un paquete reservado sin una decisión tomada confunde: no queda claro qué convención seguir en
un endpoint nuevo.

## Decisión

La API de MedicalOS es REST sobre NestJS. Se borra `@medicalos/trpc`. Los contratos se comparten con
los paquetes de tipos y de validaciones, no con un router tipado.

## Alternativas consideradas

- **tRPC.** Su principal ventaja es que el cliente conoce los tipos del servidor sin generar código.
  Aquí esa ventaja se reduce: solo hay un cliente (el servidor de Next) y los tipos y esquemas ya se
  comparten por paquete. A cambio habría que montar tRPC dentro de Nest con un adaptador y rehacer
  sobre middlewares de tRPC los roles, la auditoría y el manejo de errores (`{ code, message }`
  en los 409), o mantener dos estilos de API a la vez.
- **REST con cliente generado desde OpenAPI** (`@nestjs/swagger` + generador). Daría tipos de
  respuesta exactos en el cliente. Hoy no compensa el paso de generación con un solo consumidor;
  queda como opción si llegan más (ver Consecuencias).

## Consecuencias

- Una sola convención para endpoints nuevos: controller de Nest, `@Roles()`, `@Audit()` si toca
  datos clínicos, esquema Zod en `@medicalos/validations` y su documentación en la
  [referencia de la API](../api/referencia.md).
- REST sirve tal cual a los consumidores que vendrán: webhooks (Clerk, Stripe), una app móvil o
  integraciones con terceros (laboratorios, facturación).
- Los tipos de respuesta en la web se escriben a mano (por ejemplo, `Appointment` en
  `apps/web/lib/agenda.ts`) y pueden desalinearse del DTO de la API. Mitigación actual: los DTO y
  sus tipos web se cambian en el mismo PR. Si aparecen más clientes o desajustes reales, generar un
  cliente desde OpenAPI o mover los DTO de respuesta a `@medicalos/types`.
