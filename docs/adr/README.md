# Registro de decisiones de arquitectura (ADR)

Un ADR explica una decisión importante: el contexto, lo que se decidió y lo que implica. Sirve para
que dentro de seis meses nadie tenga que adivinar por qué algo es como es.

Los ADR 0001–0004 se escribieron después de implementar, a partir del código, los comentarios y los
mensajes de commit. Si alguno no refleja el razonamiento original, corrígelo.

| # | Decisión | Estado |
|---|---|---|
| [0001](0001-schema-por-clinica.md) | Un schema de Postgres por clínica | Aceptada |
| [0002](0002-clerk-organizaciones.md) | Clerk para identidad; una organización por clínica | Aceptada |
| [0003](0003-cliente-prisma-por-schema.md) | Un PrismaClient por schema en lugar de `SET search_path` | Aceptada |
| [0004](0004-bitacora-append-only.md) | Bitácora de auditoría obligatoria y append-only | Aceptada |
| [0005](0005-infraestructura-de-despliegue.md) | Infraestructura de despliegue | Propuesta |
| [0006](0006-api-rest.md) | API REST con NestJS; sin tRPC | Aceptada |
| [0007](0007-formularios-por-especialidad.md) | Expediente con campos comunes y formularios versionados por especialidad | Aceptada |
| [0008](0008-almacenamiento-de-archivos.md) | Archivos en almacenamiento compatible con S3, con subida directa | Aceptada |

## Cómo escribir uno nuevo

1. Copia la plantilla de abajo en `NNNN-titulo-corto.md` con el siguiente número.
2. Inclúyelo en el PR que implementa la decisión (o antes, si se quiere discutir primero).
3. Agrégalo a la tabla.
4. Un ADR aceptado no se reescribe: si la decisión cambia, se crea uno nuevo que lo reemplaza y se
   marca el viejo como _Reemplazada por NNNN_.

```markdown
# NNNN. Título

- Estado: Propuesta | Aceptada | Reemplazada por NNNN
- Fecha: AAAA-MM-DD

## Contexto
Qué problema hay y qué restricciones importan.

## Decisión
Qué se decidió, en una o dos frases claras.

## Alternativas consideradas
Qué más se evaluó y por qué no.

## Consecuencias
Qué se gana, qué se pierde, qué hay que vigilar.
```
