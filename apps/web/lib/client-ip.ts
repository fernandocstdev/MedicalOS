import { isIP } from 'node:net';

const clean = (value: string | null | undefined) => {
  const ip = value?.trim().replace(/^::ffff:(?=\d+\.)/i, '');
  return ip && isIP(ip) ? ip : undefined;
};

/**
 * IP de quien abrió el portal. Detrás de un proveedor conviene `CLIENT_IP_SOURCE_HEADER`: el encabezado que su
 * proxy siempre sobrescribe (p. ej. `cf-connecting-ip`). Sin él se usa el último valor de `x-forwarded-for`, el
 * que agregó el proxy más cercano: los anteriores los puede inventar el navegador.
 */
export function clientIp(headers: Pick<Headers, 'get'>, sourceHeader = process.env.CLIENT_IP_SOURCE_HEADER?.trim()): string | undefined {
  if (sourceHeader) return clean(headers.get(sourceHeader));
  return clean(headers.get('x-forwarded-for')?.split(',').at(-1));
}
