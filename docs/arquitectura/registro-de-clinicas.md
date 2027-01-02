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
   2. Crea la fila en `public.tenants` en `TRIALING`, plan `CLINICA`, con `trial_ends_at` a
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
| Médico | Pregunta si da consulta; si sí, el perfil de médico de quien registró la clínica. Si solo administra, sigue a Servicios | Hay un médico |
| Horario | Horario semanal (propone lunes a viernes, 9 a 14 y 16 a 19) | Un médico tiene horario |
| Servicios | Servicios con duración y precio | Hay un servicio activo |
| Privacidad | Datos del responsable; publica el aviso | El aviso está completo |

- Usa los mismos formularios y endpoints que Agenda y Configuración. El avance no se guarda: se deduce de
  los datos (`GET /clinic/onboarding`), así que también cuenta lo que se capture fuera del asistente.
- Al terminar o elegir "Terminar después" se guarda `tenants.onboarding_completed_at` y ya no se abre solo.
- "Cerrar sesión" está siempre a la vista, también en el registro.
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

## Prueba gratis

La clínica nace en `TRIALING` con `TRIAL_DAYS` (14) días y los límites
de `TRIAL_PLAN` (Clínica), para que un consultorio con varios médicos pueda probarlo completo. Las reglas están en
[`subscription.ts`](../../packages/@medicalos/types/src/subscription.ts), compartidas por API, web y scripts:

- Se cuenta por días completos en la zona de la clínica: el último día se trabaja hasta la medianoche, para
  que nunca venza a media consulta.
- Una clínica en `TRIALING` sin `trial_ends_at` (altas con el script) no vence.

**Al vencer queda en solo lectura.** No cambia nada en la base: se calcula en cada request. El
[`ReadOnlyGuard`](../../apps/api/src/auth/read-only.guard.ts) deja pasar toda consulta y descarga, porque la
clínica debe conservar sus expedientes (NOM-004), y responde 402 `TRIAL_ENDED` a los cambios, salvo los que
llevan `@AllowedInReadOnly()`:

| Sigue disponible | Por qué |
|---|---|
| Registrar y resolver solicitudes ARCO; aviso de privacidad | Obligación legal con plazo |
| Guardar, completar o cancelar una consulta ya abierta | No dejar una nota a medias |
| Cerrar la caja | Terminar el turno abierto |
| Editar o desactivar usuarios; cancelar invitaciones | Poder quitar accesos |
| Editar o desactivar una sucursal | Poder bajar a un plan menor |
| Contratar un plan y abrir el portal de pago | Salir de solo lectura |
| Cerrar el asistente inicial y ocultar "Primeros pasos" | Si no, el inicio regresaría siempre al asistente |

Rectificar datos de un paciente por una solicitud ARCO sí requiere la clínica activa; si hace falta, se
extiende la prueba.

En el web, el administrador ve los días que quedan en el inicio y el detalle en Configuración → Plan. En los
últimos 3 días, y al vencer, el aviso sale a todo el equipo en todas las pantallas.

El plan se contrata en [Configuración → Plan](suscripcion-y-cobro.md). Una suscripción que termina (`CANCELLED`) deja a
la clínica con las mismas reglas de solo lectura, con el código `SUBSCRIPTION_ENDED`. La prueba también se extiende, y
una clínica se activa sin cobro, [con un comando](../operacion/clinicas-y-migraciones.md#extender-la-prueba-o-activar-una-clínica).

## Pendiente

- Desactivar en el dashboard de Clerk la opción para que los usuarios creen organizaciones
  (Organizations → Settings): una organización creada así no tiene clínica.
- Alta con la sesión compartida en desarrollo: Clerk de desarrollo guarda una sesión por host, así que
  al abrir el subdominio de la clínica nueva pide entrar otra vez. En producción los subdominios
  comparten la sesión del dominio raíz.
- Avisos de fin de prueba por correo.
