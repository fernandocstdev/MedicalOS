import { ServiceUnavailableException } from '@nestjs/common';
import { detectContentType } from './file-type';
import { contentDisposition, StorageService } from './storage.service';

const CONFIG = { endpoint: 'http://localhost:7070', region: 'us-east-1', bucket: 'medicalos', accessKey: 'a', secretKey: 's' };

describe('detectContentType', () => {
  it.each([
    ['%PDF-1.7 …', 'application/pdf'],
    [[0xff, 0xd8, 0xff, 0xe0], 'image/jpeg'],
    [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'image/png'],
    ['RIFF\x00\x00\x00\x00WEBPVP8 ', 'image/webp'],
    ['RIFF\x00\x00\x00\x00WAVEfmt ', null],
    ['<html><script>', null],
    ['MZ\x90\x00', null],
    ['', null],
  ] as const)('%p → %s', (bytes, expected) => {
    expect(detectContentType(Buffer.from(bytes as string, 'latin1'))).toBe(expected);
  });
});

describe('contentDisposition', () => {
  it('conserva acentos y no deja salir del encabezado', () => {
    expect(contentDisposition('inline', 'Biometría "x".pdf')).toBe(`inline; filename="Biometria _x_.pdf"; filename*=UTF-8''Biometr%C3%ADa%20%22x%22.pdf`);
    expect(contentDisposition('attachment')).toBe('attachment');
  });
});

describe('StorageService', () => {
  it('sin configuración responde 503 STORAGE_DISABLED', () => {
    const storage = new StorageService({});
    expect(storage.enabled).toBe(false);
    expect(() => storage.uploadUrl('k', { contentType: 'image/png', size: 1 })).toThrow(ServiceUnavailableException);
  });

  it('firma tipo y tamaño al subir, sin suma de comprobación que el navegador no mande', async () => {
    const url = new URL(await new StorageService({ storage: CONFIG }).uploadUrl('uploads/t/p/1', { contentType: 'application/pdf', size: 10 }));
    expect(url.pathname).toBe('/medicalos/uploads/t/p/1');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('900');
    expect([...url.searchParams.keys()].filter((key) => /checksum/i.test(key))).toEqual([]);
  });

  it('el enlace para ver dura 5 minutos y lleva el nombre', async () => {
    const url = new URL(await new StorageService({ storage: CONFIG }).downloadUrl('k', { fileName: 'a.pdf', download: true }));
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('response-content-disposition')).toMatch(/^attachment; filename="a.pdf"/);
  });
});
