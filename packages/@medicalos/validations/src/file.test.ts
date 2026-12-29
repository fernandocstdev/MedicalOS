import { describe, expect, it } from 'vitest';
import { fileLinkQuerySchema, filePlacementSchema, fileUploadSchema, patientFileSchema } from './file';

const uploadId = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';

describe('archivos', () => {
  it('acepta PDF e imágenes de hasta 20 MB', () => {
    expect(fileUploadSchema.safeParse({ contentType: 'application/pdf', size: 20 * 1024 * 1024 }).success).toBe(true);
    expect(fileUploadSchema.safeParse({ contentType: 'application/pdf', size: 20 * 1024 * 1024 + 1 }).success).toBe(false);
    expect(fileUploadSchema.safeParse({ contentType: 'application/pdf', size: 0 }).success).toBe(false);
    expect(fileUploadSchema.safeParse({ contentType: 'image/svg+xml', size: 10 }).success).toBe(false);
    expect(fileUploadSchema.safeParse({ contentType: 'text/html', size: 10 }).success).toBe(false);
  });

  it('limpia el nombre y exige que no quede vacío', () => {
    expect(patientFileSchema.parse({ uploadId, category: 'STUDY', name: ' Biometría\r\nhemática  ' }).name).toBe('Biometría hemática');
    expect(patientFileSchema.safeParse({ uploadId, category: 'STUDY', name: ' \n ' }).success).toBe(false);
    expect(patientFileSchema.safeParse({ uploadId, category: 'NOPE', name: 'x' }).success).toBe(false);
  });

  it('solo los clínicos van en una consulta, y la pieza solo ahí', () => {
    const file = { uploadId, category: 'XRAY', name: 'x' };
    expect(patientFileSchema.safeParse({ ...file, encounterId: uploadId, tooth: 36 }).success).toBe(true);
    expect(patientFileSchema.safeParse({ ...file, encounterId: uploadId, tooth: 19 }).success).toBe(false);
    expect(patientFileSchema.safeParse({ ...file, tooth: 36 }).success).toBe(false);
    expect(patientFileSchema.safeParse({ ...file, category: 'INSURANCE', encounterId: uploadId }).success).toBe(false);
    expect(filePlacementSchema.parse({ encounterId: null })).toEqual({ encounterId: null, tooth: null });
    expect(filePlacementSchema.safeParse({ encounterId: null, tooth: 36 }).success).toBe(false);
  });

  it('por defecto el enlace es para abrir, no para descargar', () => {
    expect(fileLinkQuerySchema.parse({}).download).toBe(false);
    expect(fileLinkQuerySchema.parse({ download: '1' }).download).toBe(true);
  });
});
