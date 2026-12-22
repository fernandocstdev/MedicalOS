import type { Request, Response } from 'express';
import { CLIENT_IP_HEADER, INTERNAL_KEY_HEADER } from '@medicalos/types';
import { clientIpMiddleware } from './client-ip.middleware';

const KEY = 'clave-compartida';

function ipFor(headers: Record<string, string>, configuredKey: string | undefined = KEY): string | undefined {
  const request = Object.create({ get ip() { return '10.0.0.1'; } }, { headers: { value: headers } }) as Request;
  const next    = jest.fn();
  clientIpMiddleware(configuredKey)(request, {} as Response, next);
  expect(next).toHaveBeenCalledTimes(1);
  return request.ip;
}

describe('clientIpMiddleware', () => {
  it('usa la IP que reenvía el portal con la clave correcta', () => {
    expect(ipFor({ [CLIENT_IP_HEADER]: '189.203.1.5', [INTERNAL_KEY_HEADER]: KEY })).toBe('189.203.1.5');
    expect(ipFor({ [CLIENT_IP_HEADER]: '2806:2f0::1', [INTERNAL_KEY_HEADER]: KEY })).toBe('2806:2f0::1');
  });

  it.each([
    ['sin clave',              { [CLIENT_IP_HEADER]: '189.203.1.5' }],
    ['con otra clave',         { [CLIENT_IP_HEADER]: '189.203.1.5', [INTERNAL_KEY_HEADER]: 'otra' }],
    ['con un valor que no es IP', { [CLIENT_IP_HEADER]: 'hola', [INTERNAL_KEY_HEADER]: KEY }],
    ['sin IP',                 { [INTERNAL_KEY_HEADER]: KEY }],
  ])('conserva la de la conexión %s', (_case, headers) => {
    expect(ipFor(headers as Record<string, string>)).toBe('10.0.0.1');
  });

  it('sin clave configurada no le cree a nadie', () => {
    const request = Object.create({ get ip() { return '10.0.0.1'; } }, { headers: { value: { [CLIENT_IP_HEADER]: '1.2.3.4', [INTERNAL_KEY_HEADER]: '' } } }) as Request;
    clientIpMiddleware(undefined)(request, {} as Response, jest.fn());
    expect(request.ip).toBe('10.0.0.1');
  });
});
