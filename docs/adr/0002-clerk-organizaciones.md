# 0002. Clerk para identidad; una organización por clínica

- Estado: Aceptada
- Fecha: 2026-12-06

## Contexto

El sistema necesita login seguro (contraseñas, MFA, recuperación de cuenta), personas que trabajan
en más de una clínica y una forma confiable de saber a qué clínica pertenece cada request.

## Decisión

La identidad se delega en Clerk. Cada clínica es una organización de Clerk, ligada a
`public.tenants.clerk_organization_id`. La API acepta un request solo si la organización activa del
token coincide con la de la clínica seleccionada, y el usuario existe y está activo en `users` del
schema de esa clínica. El rol que cuenta es `users.role`, guardado en la base de la clínica.

El slug (subdominio o `X-Tenant-Slug`) solo selecciona la clínica; nunca autoriza.

## Alternativas consideradas

- **Autenticación propia.** Control total, pero hay que construir y mantener contraseñas, MFA,
  sesiones y recuperación, con el riesgo de seguridad que implica.
- **Roles en Clerk.** Evita duplicar, pero deja una decisión clínica (quién puede ver qué) fuera de
  la base de la clínica y de su bitácora.

## Consecuencias

- Una persona puede pertenecer a varias clínicas y cambiar de una a otra con el selector de
  organizaciones.
- Hay dos registros por usuario (Clerk y `users`) que deben mantenerse en sincronía. Hoy el alta es
  manual (script); falta un webhook para reflejar bajas de la organización.
- Dependencia de un proveedor externo para el login, y los datos de cuenta (correo, nombre) viven
  también fuera de la infraestructura propia.
