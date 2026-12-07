# 0004. Bitácora de auditoría obligatoria y append-only

- Estado: Aceptada
- Fecha: 2026-12-06

## Contexto

La NOM-024 pide registrar quién accede a la información de salud y qué modifica, y que ese registro
sea confiable. Una bitácora que se puede editar, o que se escribe "cuando se puede", no sirve como
evidencia.

## Decisión

- Los endpoints que leen el detalle o modifican datos de pacientes llevan `@Audit()`. Un interceptor
  global escribe en `audit_logs` del schema de la clínica **antes** de responder; si la escritura
  falla, el request falla.
- Un trigger en la base rechaza `UPDATE` y `DELETE` sobre `audit_logs` (salvo el `SET NULL` de
  `user_id` al borrar un usuario).
- La bitácora guarda **los nombres** de los campos enviados, nunca sus valores.

## Alternativas consideradas

- **Escritura asíncrona (cola o evento).** Más rápida, pero un acceso podría entregarse sin quedar
  registrado.
- **Guardar el antes/después completo.** Más útil para reconstruir cambios, pero duplica datos
  clínicos en una tabla que no se puede borrar, lo que choca con la cancelación ARCO.

## Consecuencias

- Cada request auditado hace una escritura extra en la base.
- La garantía append-only la da la base, no el código: ni un bug ni un script pueden reescribir la
  historia sin quitar el trigger (lo que requiere una migración visible).
- La bitácora dice qué campos cambiaron, pero no a qué valor. Si hace falta el historial de valores,
  necesita una tabla de versiones aparte con su propia política ARCO.
