import type { ApiConfig } from '../config/api-config';
import { EmailService } from './email.service';

const MESSAGE = { key: 'k1', fromName: 'Clínica "ABC" <x>\r\nBcc: a', to: 'ana@example.com', subject: 's', text: 't', html: '<p>t</p>' };
const service = new EmailService({ email: { resendApiKey: 're_1', from: 'avisos@medicalos.mx' } } as ApiConfig);
const fetchMock = jest.spyOn(globalThis, 'fetch');

beforeEach(() => fetchMock.mockReset());
afterAll(() => fetchMock.mockRestore());

const respond = (status: number, body: object = {}) => fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('EmailService', () => {
  it('envía con la llave de idempotencia y un remitente que no altera el encabezado', async () => {
    respond(200, { id: 'e1' });
    await expect(service.send(MESSAGE)).resolves.toBe('sent');
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({ authorization: 'Bearer re_1', 'idempotency-key': 'k1' });
    expect(JSON.parse(init.body as string)).toMatchObject({ from: '"Clínica ABC x Bcc: a" <avisos@medicalos.mx>', to: ['ana@example.com'] });
  });

  it.each([
    [422, {}, 'rejected'], [400, {}, 'rejected'], [401, {}, 'blocked'], [403, {}, 'blocked'], [429, {}, 'blocked'], [500, {}, 'unavailable'],
    [409, { name: 'invalid_idempotent_request' }, 'sent'], [409, { name: 'concurrent_idempotent_requests' }, 'unavailable'],
  ])('%i %j → %s', async (status, body, expected) => {
    respond(status, body);
    await expect(service.send(MESSAGE)).resolves.toBe(expected);
  });

  it('sin red se puede reintentar; sin configurar no llama al servicio', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(service.send(MESSAGE)).resolves.toBe('unavailable');
    fetchMock.mockClear();
    const off = new EmailService({} as ApiConfig);
    expect(off.enabled).toBe(false);
    await expect(off.send(MESSAGE)).resolves.toBe('blocked');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
