import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { API_CONFIG, type ApiConfig } from '../config/api-config';

/** Lo que dura un enlace para subir: alcanza para 20 MB con una conexión lenta. */
export const UPLOAD_URL_SECONDS = 15 * 60;
/** Lo que dura un enlace para ver: se usa en cuanto se abre. */
export const DOWNLOAD_URL_SECONDS = 5 * 60;

/** Bytes del inicio que se leen para reconocer el formato. */
const HEAD_BYTES = 16;

export interface StoredObject {
  size: number;
  /** Identifica esta versión del contenido: copiar con él garantiza copiar lo que se revisó */
  etag: string;
  head: Buffer;
}

/**
 * Archivos en un almacenamiento compatible con S3. El navegador sube y descarga directo, con enlaces firmados
 * de corta duración; por la API no pasa el contenido. Ver docs/arquitectura/archivos.md.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3?:    S3Client;
  private readonly bucket: string = '';

  constructor(@Inject(API_CONFIG) { storage }: Pick<ApiConfig, 'storage'>) {
    if (!storage) {
      this.logger.warn('S3_* sin configurar: los archivos de pacientes están desactivados');
      return;
    }
    this.bucket = storage.bucket;
    this.s3 = new S3Client({
      endpoint:       storage.endpoint,
      region:         storage.region,
      credentials:    { accessKeyId: storage.accessKey, secretAccessKey: storage.secretKey },
      forcePathStyle: true,
      // Sin esto el SDK firma una suma de comprobación que el navegador no puede mandar
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  get enabled(): boolean {
    return this.s3 !== undefined;
  }

  private client(): S3Client {
    if (!this.s3) throw new ServiceUnavailableException({ code: 'STORAGE_DISABLED', message: 'File storage is not configured' });
    return this.s3;
  }

  /** Enlace para subir un solo archivo con `PUT`; el tipo y el tamaño van firmados. */
  uploadUrl(key: string, { contentType, size }: { contentType: string; size: number }): Promise<string> {
    return getSignedUrl(
      this.client(),
      new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType, ContentLength: size }),
      { expiresIn: UPLOAD_URL_SECONDS, signableHeaders: new Set(['host', 'content-type', 'content-length']) },
    );
  }

  /** Enlace para ver o descargar un archivo. El tipo es el que detectó la API, guardado con el archivo. */
  downloadUrl(key: string, { fileName, download = false }: { fileName?: string; download?: boolean } = {}): Promise<string> {
    return getSignedUrl(
      this.client(),
      new GetObjectCommand({
        Bucket: this.bucket, Key: key,
        ResponseContentDisposition: contentDisposition(download ? 'attachment' : 'inline', fileName),
        ResponseCacheControl:       'private, no-store',
      }),
      { expiresIn: DOWNLOAD_URL_SECONDS },
    );
  }

  /** Tamaño y primeros bytes de un archivo subido; `null` si no existe. */
  async inspect(key: string): Promise<StoredObject | null> {
    const target = { Bucket: this.bucket, Key: key };
    try {
      const { ContentLength: size = 0, ETag: etag = '' } = await this.client().send(new HeadObjectCommand(target));
      if (size === 0) return { size, etag, head: Buffer.alloc(0) };
      const { Body } = await this.client().send(new GetObjectCommand({ ...target, Range: `bytes=0-${HEAD_BYTES - 1}`, IfMatch: etag }));
      return { size, etag, head: Buffer.from(await Body!.transformToByteArray()) };
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  /** Copia solo si el origen sigue siendo el que se revisó; `false` si cambió o ya no está. */
  async copy(from: string, to: string, { etag, contentType }: { etag: string; contentType: string }): Promise<boolean> {
    try {
      await this.client().send(new CopyObjectCommand({
        Bucket: this.bucket, Key: to, CopySource: `${this.bucket}/${from}`, CopySourceIfMatch: etag,
        ContentType: contentType, MetadataDirective: 'REPLACE',
      }));
      return true;
    } catch (error) {
      if (isMissing(error)) return false;
      throw error;
    }
  }

  /** Borra sin interrumpir: si falla queda un archivo que nadie puede abrir, y se avisa en el log. */
  async discard(key: string): Promise<void> {
    try {
      await this.client().send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    } catch (error) {
      this.logger.warn(`No se pudo borrar ${key}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

/** No existe (404) o ya no es la versión revisada (412). */
const isMissing = (error: unknown) =>
  error instanceof S3ServiceException && [404, 412].includes(error.$metadata.httpStatusCode ?? 0);

/** Nombre con acentos según RFC 6266: una versión ASCII y otra en UTF-8. */
export function contentDisposition(type: 'inline' | 'attachment', fileName?: string): string {
  if (!fileName) return type;
  const ascii = fileName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]|["\\%]/g, '_');
  const utf8  = encodeURIComponent(fileName).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${type}; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}
