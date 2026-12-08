# 0005. Infraestructura de despliegue

- Estado: Propuesta
- Fecha: 2026-12-07

## Contexto

Todavía no se ha decidido dónde corre MedicalOS. Requisitos que vienen del diseño actual:

- **Subdominio comodín** (`*.medicalos.mx`) con TLS para el web.
- Una **API Node de larga vida** (NestJS) con un pool de conexiones por clínica
  ([ADR 0003](0003-cliente-prisma-por-schema.md)). Un entorno serverless que crea una instancia por
  request multiplicaría las conexiones.
- **PostgreSQL 16 administrado** con respaldos, cifrado en reposo y conexión directa para migraciones.
- Una forma de correr **tareas de una sola vez** (migraciones) antes de cada release.
- Datos de salud de pacientes en México: conviene una región cercana y un proveedor que firme
  acuerdos de tratamiento de datos.

## Opciones

| | A. Vercel + Railway/Render | B. Contenedores en AWS (ECS Fargate + RDS) | C. Docker en un VPS |
|---|---|---|---|
| Web | Vercel (soporta comodines y Next 16 sin configurar) | Contenedor detrás de un ALB | Contenedor detrás de Caddy/Traefik |
| API | Servicio en Railway/Render | Contenedor en ECS | Contenedor |
| Postgres | Railway/Render, o Neon/Supabase | RDS | Administrado aparte (no en el mismo VPS) |
| Migraciones | Job o comando de pre-deploy | Tarea ECS de una sola corrida | Paso del script de deploy |
| Esfuerzo inicial | Bajo | Alto | Medio |
| Costo inicial | Bajo | Medio-alto | Bajo |
| Control y cumplimiento | Medio | Alto (región `us-east-1`/`mx-central-1`, BAA, KMS) | Depende de quien lo opere |
| Riesgo operativo | Bajo | Medio | Alto (parches, TLS, respaldos a cargo propio) |

## Recomendación preliminar

Empezar con **A** para validar el producto con las primeras clínicas. Pasar a **B** cuando haya
requisitos contractuales de cumplimiento o un volumen que lo justifique. Las dos usan Postgres
administrado, así que el cambio no obliga a rediseñar la aplicación.

## Decisión

_Pendiente._ Al decidir, cambia el estado a _Aceptada_, documenta la elección aquí y agrega los
comandos concretos en [Deploy](../operacion/deploy.md).

## Consecuencias

Se escriben al aceptar la decisión.
