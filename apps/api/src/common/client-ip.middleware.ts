import { timingSafeEqual, createHash } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextFunction, Request, Response } from 'express';
import { CLIENT_IP_HEADER, INTERNAL_KEY_HEADER } from '@medicalos/types';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Pone en `request.ip` la IP de la persona que reenvía el portal, para la bitácora. Solo le cree a quien
 * presenta la clave compartida: si no, cualquiera con sesión podría llamar a la API e inventar su IP.
 */
export function clientIpMiddleware(internalApiKey: string | undefined) {
  const expected = internalApiKey ? digest(internalApiKey) : undefined;

  return (request: Request, _response: Response, next: NextFunction): void => {
    const key = request.headers[INTERNAL_KEY_HEADER];
    const ip  = request.headers[CLIENT_IP_HEADER];
    if (expected && typeof key === 'string' && typeof ip === 'string' && isIP(ip) && timingSafeEqual(digest(key), expected)) {
      // En Express `ip` es un getter del prototipo: se tapa en este request
      Object.defineProperty(request, 'ip', { value: ip, configurable: true, enumerable: true });
    }
    next();
  };
}
