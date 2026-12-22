/** IP de la persona, que el portal reenvía a la API (la conexión llega desde el servidor de Next). */
export const CLIENT_IP_HEADER = 'x-medicalos-client-ip';
/** Clave compartida que prueba que la petición viene del portal; sin ella la API ignora `CLIENT_IP_HEADER`. */
export const INTERNAL_KEY_HEADER = 'x-medicalos-internal-key';
