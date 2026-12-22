# 0003. Un PrismaClient por schema en lugar de `SET search_path`

- Estado: Aceptada
- Fecha: 2026-12-06

## Contexto

Con un schema por clínica ([ADR 0001](0001-schema-por-clinica.md)), cada request debe consultar el
schema correcto. La forma clásica en Postgres es `SET search_path TO tenant_x` al inicio del request.

## Decisión

Se crea un `PrismaClient` por schema, con la URL `?schema=tenant_x&connection_limit=N`, guardado en
una caché LRU acotada (`TenantClientRegistry`; por defecto 12 clientes × 3 conexiones,
configurable). El `AuthGuard` entrega al request el
cliente de su clínica.

## Alternativas consideradas

- **`SET search_path` por request.** Prisma usa un pool de conexiones compartido entre requests: el
  `search_path` puesto por un request puede quedar en la conexión que usa el siguiente, de otra
  clínica. Evitarlo exige envolver todo en transacciones y no tiene red de seguridad si alguien lo
  olvida.

## Consecuencias

- Es imposible que una consulta use el schema de otra clínica por una conexión reciclada.
- Cada cliente tiene su propio pool, así que el total de conexiones es clientes × conexiones por
  instancia. Los defaults (36, y el doble al publicar) caben en un Postgres estándar; para escalar se ajustan
  `TENANT_DB_MAX_CLIENTS`/`TENANT_DB_CONNECTION_LIMIT` o se pone un pooler delante.
- La primera consulta a una clínica que no está en caché paga el costo de crear el cliente.
