# 0001. Un schema de Postgres por clínica

- Estado: Aceptada
- Fecha: 2026-12-06

## Contexto

MedicalOS es multiempresa: una instalación atiende a muchas clínicas, y cada una guarda datos de
salud, que la LFPDPPP trata como datos personales sensibles. Que una clínica vea datos de otra es el
peor fallo posible del sistema.

## Decisión

Cada clínica tiene su propio schema (`tenant_<slug>`) en una misma base de datos. El schema `public`
solo guarda el registro de clínicas (`tenants`). Las migraciones del dominio se generan una vez
contra `tenant_template` y se aplican igual a cada schema.

## Alternativas consideradas

- **Tablas compartidas con columna `tenant_id`.** Más simple de operar, pero el aislamiento depende de
  que ninguna consulta olvide el filtro (o de Row Level Security bien configurado en cada tabla).
- **Una base de datos por clínica.** Aislamiento máximo, pero multiplica conexiones, respaldos y costo
  de infraestructura desde la primera clínica.

## Consecuencias

- Una consulta sin filtro solo puede ver los datos de una clínica: el aislamiento lo da el schema.
- Exportar o borrar todos los datos de una clínica es exportar o borrar un schema.
- Cada migración debe aplicarse a todos los schemas (`pnpm db:migrate:tenants`) y puede fallar a la
  mitad, dejando clínicas en versiones distintas. Las migraciones tienen que ser compatibles hacia
  atrás.
- Las consultas entre clínicas (métricas de plataforma) son más difíciles.
- El número de conexiones crece con las clínicas activas; ver [ADR 0003](0003-cliente-prisma-por-schema.md).
