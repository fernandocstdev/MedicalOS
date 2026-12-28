# Documentación de MedicalOS

Documentación técnica y de producto del proyecto. El [README de la raíz](../README.md) es el arranque
rápido; aquí está el detalle.

## Índice

| Sección | Documento | Para qué sirve |
|---|---|---|
| Producto | [Alcance y estado](producto/alcance-y-estado.md) | Qué debe hacer el sistema y qué está construido hoy, módulo por módulo |
| Arquitectura | [Visión general](arquitectura/vision-general.md) | Stack, monorepo, cómo viaja un request de punta a punta |
| | [Multi-tenancy](arquitectura/multi-tenancy.md) | Schema por clínica, resolución del tenant, clientes Prisma |
| | [Autenticación y permisos](arquitectura/autenticacion-y-permisos.md) | Clerk, organizaciones, guards y roles |
| | [Registro de clínicas](arquitectura/registro-de-clinicas.md) | Alta de una clínica por autoservicio desde el portal raíz, prueba y código de acceso |
| | [Suscripción y cobro](arquitectura/suscripcion-y-cobro.md) | Planes, contratación con Stripe, avisos y puesta en marcha |
| | [Auditoría](arquitectura/auditoria.md) | Bitácora append-only y cómo auditar un endpoint nuevo |
| | [Límites de uso](arquitectura/limites-de-uso.md) | Rate limiting con Redis: qué se cuenta, respuestas 429 y qué pasa si Redis falla |
| | [Archivos de pacientes](arquitectura/archivos.md) | Fotografía, adjuntos y logotipo: cómo se suben, quién los ve y qué pasa al quitarlos |
| | [Recordatorios de citas](arquitectura/recordatorios.md) | A quién se le envían, cuándo y cómo se evitan duplicados |
| | [Modelo de datos](arquitectura/modelo-de-datos.md) | Tablas de `public` y del schema de tenant |
| | [Decisiones (ADR)](adr/README.md) | Por qué se eligió cada pieza importante |
| API | [Referencia de la API](api/referencia.md) | Endpoints, headers, errores |
| Cumplimiento | [Normativa mexicana](cumplimiento/normativa.md) | NOM-024, NOM-004 y LFPDPPP: qué cubre el código y qué falta |
| Desarrollo | [Guía de desarrollo](desarrollo/guia.md) | Entorno local, flujo de git, convenciones, cómo agregar un módulo |
| | [Sistema de diseño](desarrollo/linea-de-diseno.md) | Norma visual y de UX: paleta, tipografía, espaciado, componentes, módulos clínicos, accesibilidad y qué falta aplicar |
| Operación | [Clínicas y migraciones](operacion/clinicas-y-migraciones.md) | Alta de clínicas, migraciones por tenant, variables de entorno |
| | [Deploy](operacion/deploy.md) | Dominios, variables por componente, orden de un release, rollback |

## Convenciones de esta carpeta

- Todo en español, igual que el código y los commits.
- Cada documento describe **lo que hay en `main`**. Lo planeado se marca como tal
  (_Pendiente_, _v2_) para no confundirlo con lo construido.
- Si un PR cambia un comportamiento documentado aquí, actualiza el documento en el mismo PR.
- Las rutas a código son relativas al documento, para que funcionen en GitHub y en el editor.
- Los diagramas van en Mermaid dentro del Markdown, así se versionan con el texto.
- Una decisión de arquitectura nueva se registra como ADR (ver [adr/README.md](adr/README.md)).
