# Registro de clínicas (autoservicio)

Cualquier persona con cuenta de Clerk puede registrar su clínica desde el **portal raíz** (el dominio
sin subdominio: `medicalos.mx`, en local `localhost:3000`). Quien la registra queda como su
administrador y después invita al equipo desde Configuración → Usuarios.

## Flujo

1. La persona crea su cuenta o entra (Clerk). El portal raíz la lleva a
   [`/cuenta`](../../apps/web/app/cuenta/page.tsx): sus clínicas, con enlace al portal de cada una.
   Si no tiene ninguna, pasa directo a [`/registro`](../../apps/web/app/registro/page.tsx).
2. En `/registro` captura el nombre de la clínica, el subdominio (se sugiere a partir del nombre con
   `suggestTenantSlug` y se revisa si está libre mientras escribe), su nombre y apellidos y, en
   piloto, el código de acceso.
3. `POST /account/clinics` ([`account.service.ts`](../../apps/api/src/account/account.service.ts)):
   1. Revisa el código de acceso, que el subdominio no esté reservado, que la cuenta no haya
      registrado ya `MAX_CLINICS_PER_ACCOUNT` (3) clínicas y que su correo principal esté verificado.
   2. Crea la fila en `public.tenants` en `TRIALING`, plan `STARTER`, con `trial_ends_at` a
      `TRIAL_DAYS` (14) días. El índice único del slug decide si dos personas eligen el mismo a la vez
      (409 `SLUG_TAKEN`).
   3. Crea la organización en Clerk con la persona como miembro (`createdBy`).
   4. Crea el schema `tenant_<slug>` y le aplica las migraciones (`prisma migrate deploy`, en un
      proceso aparte para no bloquear la API).
   5. Crea a la persona como `CLINIC_ADMIN`, ya ligada a su `clerk_id`, y registra `clinic.create` en
      la bitácora de la clínica.
   Si un paso falla, deshace los anteriores (schema, organización y fila) y responde 502.
4. El web activa la organización nueva en la sesión (`setActive`) y abre
   `https://<slug>.medicalos.mx`.

## Configuración inicial

La primera vez que el administrador entra, el inicio lo lleva a
[`/bienvenida`](../../apps/web/app/bienvenida/page.tsx), un asistente de cinco pasos. Todos se pueden saltar:

| Paso | Guarda | Está listo cuando |
|---|---|---|
| Consultorio | Domicilio y teléfono de la sucursal, y zona horaria | Una sucursal activa tiene domicilio |
| Médico | El perfil de médico de quien registró la clínica, si da consulta | Hay un médico |
| Horario | Horario semanal (propone lunes a viernes, 9 a 14 y 16 a 19) | Un médico tiene horario |
| Servicios | Servicios con duración y precio | Hay un servicio activo |
| Privacidad | Datos del responsable; publica el aviso | El aviso está completo |

- Usa los mismos formularios y endpoints que Agenda y Configuración. El avance no se guarda: se deduce de
  los datos (`GET /clinic/onboarding`), así que también cuenta lo que se capture fuera del asistente.
- Al terminar o elegir "Terminar después" se guarda `tenants.onboarding_completed_at` y ya no se abre solo.
- Lo que falte aparece en "Primeros pasos", en el inicio del administrador, hasta completarlo u ocultarlo
  (`tenants.setup_list_hidden_at`).
- La zona horaria no se puede cambiar cuando ya hay citas: se guardan en UTC y se verían a otra hora.
- Las clínicas que existían antes del asistente no pasan por él, pero sí ven "Primeros pasos" si les falta algo.

## Endpoints de la cuenta

Los endpoints de `/account` no pertenecen a ninguna clínica: llevan `@SessionOnly()`, que exige un
token de Clerk válido emitido en un origen de `CLERK_AUTHORIZED_PARTIES` (el portal raíz) y no pide
tenant ni organización. Un token emitido en el subdominio de una clínica se rechaza (401). Los límites
de uso se cuentan por cuenta de Clerk. Ver la [referencia](../api/referencia.md#cuenta).

## Acceso durante el piloto

Si `SIGNUP_ACCESS_CODE` está definida en la API, el registro pide ese código (se compara en tiempo
constante). Vacía, el registro queda abierto a cualquiera con cuenta. Para dejar de pedirlo basta
quitar la variable y reiniciar la API.

## Prueba y cobro

La clínica nace en prueba de 14 días en Starter. Mientras no exista el cobro con Stripe, al vencer la
prueba no se bloquea nada: el estado y la fecha quedan listos para cuando se integre.

## Pendiente

- Desactivar en el dashboard de Clerk la opción para que los usuarios creen organizaciones
  (Organizations → Settings): una organización creada así no tiene clínica.
- Alta con la sesión compartida en desarrollo: Clerk de desarrollo guarda una sesión por host, así que
  al abrir el subdominio de la clínica nueva pide entrar otra vez. En producción los subdominios
  comparten la sesión del dominio raíz.
- Cobro con Stripe y avisos de fin de prueba.
