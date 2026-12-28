# Recordatorios de citas

Correo al paciente antes de su cita. Cada clínica los activa en Configuración → Recordatorios y elige 24 o 48 horas de
anticipación; al registrarse vienen apagados. Se envían con Resend (`RESEND_API_KEY` y `EMAIL_FROM`).

## A quién y cuándo

- Citas programadas o confirmadas que empiezan dentro del plazo y a más de dos horas.
- Pacientes activos, con correo y que no se opusieron a recibir recordatorios.
- De 8:00 a 21:00, hora de la clínica. Lo que toque de noche sale en la mañana, si aún faltan dos horas.
- Una cita agendada con menos anticipación que el plazo no lleva recordatorio: el paciente acaba de elegirla.
- Si una cita se reprograma, el nuevo horario lleva el suyo.
- Una clínica en solo lectura, suspendida o cancelada no envía.

## Cómo se envían

`RemindersService`, dentro de la API, revisa las clínicas cada cinco minutos, una por una y con una sola conexión aparte.
Depende de que la API sea un proceso de larga vida ([ADR 0005](../adr/0005-infraestructura-de-despliegue.md)).

`appointment_reminders` evita duplicados. Tiene una fila por cita y horario, con llave única: con varias instancias de la
API, solo envía la que logra crearla. Su `id` es la llave de idempotencia en Resend, así que reintentar un envío
del que no se supo el resultado no manda otro correo (Resend la recuerda 24 horas).

| Estado | Significa |
|---|---|
| `SENDING` | Reservado. Si pasan 10 minutos (la API se reinició), se retoma |
| `RETRY` | El servicio falló; se reintenta en la siguiente vuelta, hasta 5 veces |
| `SENT` | Aceptado por Resend. No garantiza que llegó a la bandeja |
| `FAILED` | Rechazado, p. ej. por una dirección inválida |

## Privacidad

El correo lleva el nombre de pila, la clínica, la fecha, la hora, el médico y el lugar. Nunca el motivo, el servicio ni la
especialidad: puede verlo otra persona. Los logs no imprimen correos ni nombres.

## Falta

- WhatsApp.
- Enlaces seguros para confirmar o cancelar desde el correo, y para dejar de recibirlos.
- Enterarse de rebotes (webhook de Resend) y mostrarlos en la cita.
