'use client';

import { CameraIcon } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useRef, useState } from 'react';
import { PHOTO_CONTENT_TYPES } from '@medicalos/types';
import { putFile, UPLOAD_FAILED } from '@/lib/files';
import { requestUpload, savePhoto } from './file-actions';

interface Props {
  patientId: string;
  firstName: string;
  lastName:  string;
  hasPhoto:  boolean;
  /** Enlace temporal */
  photoUrl:  string | null;
}

const SIZE = 512;
const ITEM = 'flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 text-sm outline-none data-highlighted:bg-muted pointer-coarse:min-h-11';

/** Recorta al centro y reduce la imagen. Volver a dibujarla también quita los datos ocultos de la foto, como la ubicación. */
async function squarePhoto(file: File): Promise<Blob | null> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(SIZE, side);
  const context = canvas.getContext('2d');
  if (!context) return null;
  // JPEG no tiene transparencia: sin fondo, saldría negra
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
}

/** Fotografía del paciente, o sus iniciales. Al tocarla se cambia o se quita. */
export function PatientPhoto({ patientId, firstName, lastName, hasPhoto, photoUrl }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [broken, setBroken] = useState<string>();

  const run = async (task: () => Promise<{ error?: string }>) => {
    setPending(true);
    setError(undefined);
    try {
      setError((await task()).error);
    } catch {
      setError(UPLOAD_FAILED);
    } finally {
      setPending(false);
    }
  };

  const upload = (file: File) => run(async () => {
    const photo = await squarePhoto(file).catch(() => null);
    if (!photo) return { error: 'No se pudo leer la imagen. Usa JPG, PNG o WebP.' };
    const target = await requestUpload(patientId, { contentType: photo.type, size: photo.size });
    if (target.error !== undefined) return target;
    if (!(await putFile(target.url, photo, photo.type))) return { error: UPLOAD_FAILED };
    return savePhoto(patientId, target.uploadId);
  });

  return (
    <div className="flex shrink-0 flex-col gap-1">
      <input ref={input} type="file" accept={PHOTO_CONTENT_TYPES.join(',')} hidden
        onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file); }} />
      <DropdownMenu.Root>
        <DropdownMenu.Trigger disabled={pending} aria-busy={pending} aria-label={pending ? 'Guardando la fotografía' : `Fotografía de ${firstName} ${lastName}: cambiar`}
          className="relative size-16 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-60">
          {photoUrl && photoUrl !== broken ? (
            // Enlace temporal de otro origen: next/image lo guardaría en su caché
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl} alt="" width={64} height={64} onError={() => setBroken(photoUrl)} className="size-16 rounded-full border object-cover" />
          ) : (
            <span aria-hidden className="flex size-16 items-center justify-center rounded-full bg-secondary text-lg font-medium text-accent-foreground">
              {`${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase()}
            </span>
          )}
          <span aria-hidden className="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full border bg-background text-muted-foreground">
            <CameraIcon className="size-3.5" strokeWidth={1.75} />
          </span>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" sideOffset={6} className="z-50 w-48 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-sm">
            <DropdownMenu.Item className={ITEM} onSelect={() => input.current?.click()}>{hasPhoto ? 'Cambiar fotografía' : 'Agregar fotografía'}</DropdownMenu.Item>
            {hasPhoto && <DropdownMenu.Item className={`${ITEM} text-destructive`} onSelect={() => void run(() => savePhoto(patientId, null))}>Quitar fotografía</DropdownMenu.Item>}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {error && <p role="alert" className="max-w-48 text-xs text-destructive">{error}</p>}
    </div>
  );
}
