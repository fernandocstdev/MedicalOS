'use client';

import { ImageIcon } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { PHOTO_CONTENT_TYPES } from '@medicalos/types';
import { Section } from '@/components/section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { putFile, UPLOAD_FAILED } from '@/lib/files';
import { requestLogoUpload, saveLogo } from './actions';

/** Más del doble de lo que ocupa en pantalla, para que salga nítido impreso */
const MAX_WIDTH  = 900;
const MAX_HEIGHT = 450;
/** Tamaño al que se buscan los márgenes: suficiente para no perder nitidez y no agotar la memoria con una foto enorme */
const WORK_SIDE  = 2000;
const UNREADABLE = 'No se pudo leer la imagen. Usa JPG, PNG o WebP.';
const INVISIBLE  = 'El logotipo es blanco o transparente: no se vería impreso. Sube una versión con color.';

function draw(source: CanvasImageSource, from: { x: number; y: number; width: number; height: number }, maxWidth: number, maxHeight: number) {
  const scale  = Math.min(1, maxWidth / from.width, maxHeight / from.height);
  const canvas = document.createElement('canvas');
  canvas.width  = Math.max(1, Math.round(from.width * scale));
  canvas.height = Math.max(1, Math.round(from.height * scale));
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, from.x, from.y, from.width, from.height, 0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

/** La parte que se distingue sobre papel blanco; `null` si no hay nada que ver. */
function visibleArea({ data, width, height }: ImageData) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 16 || Math.min(data[i], data[i + 1], data[i + 2]) > 245) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      bottom = y;
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** Le quita los márgenes blancos o transparentes y lo reduce. En PNG para conservar la transparencia y los bordes. */
async function prepareLogo(file: File): Promise<Blob | 'INVISIBLE' | null> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { canvas, context } = draw(image, { x: 0, y: 0, width: image.width, height: image.height }, WORK_SIDE, WORK_SIDE);
  image.close();
  const area = visibleArea(context.getImageData(0, 0, canvas.width, canvas.height));
  if (!area) return 'INVISIBLE';
  return new Promise((resolve) => draw(canvas, area, MAX_WIDTH, MAX_HEIGHT).canvas.toBlob(resolve, 'image/png'));
}

async function uploadLogo(file: File): Promise<{ error?: string }> {
  const logo = await prepareLogo(file).catch(() => null);
  if (!logo) return { error: UNREADABLE };
  if (logo === 'INVISIBLE') return { error: INVISIBLE };
  const target = await requestLogoUpload({ contentType: logo.type, size: logo.size });
  if (target.error !== undefined) return { error: target.error };
  if (!(await putFile(target.url, logo, logo.type))) return { error: UPLOAD_FAILED };
  return saveLogo(target.uploadId);
}

interface Props {
  hasLogo:  boolean;
  /** No hay dónde guardar archivos */
  disabled: boolean;
  /** Cómo queda el encabezado */
  children: ReactNode;
}

/** Elegir, cambiar o quitar el logotipo. Se guarda al elegirlo; el resultado se ve en el encabezado. */
export function LogoField({ hasLogo, disabled, children }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [task, setTask]     = useState<'upload' | 'remove' | null>(null);
  const [error, setError]   = useState<string>();
  const [status, setStatus] = useState('');

  const run = async (name: 'upload' | 'remove', work: () => Promise<{ error?: string }>) => {
    setTask(name);
    setError(undefined);
    setStatus('');
    const result = await work().catch(() => ({ error: UPLOAD_FAILED }));
    setError(result.error);
    if (!result.error) setStatus(name === 'upload' ? 'Logotipo guardado.' : 'Logotipo quitado.');
    setTask(null);
  };

  const choose = (label: string) => (
    <Button type="button" variant="outline" disabled={disabled || task !== null} onClick={() => input.current?.click()}>{task === 'upload' ? 'Guardando…' : label}</Button>
  );

  return (
    <>
      <input ref={input} type="file" accept={PHOTO_CONTENT_TYPES.join(',')} hidden
        onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void run('upload', () => uploadLogo(file)); }} />
      {!hasLogo && (
        <div className="flex flex-col items-center gap-2.5 rounded-xl bg-muted px-5 py-9 text-center">
          <ImageIcon aria-hidden className="size-6 text-muted-foreground" strokeWidth={1.5} />
          <div>
            <p className="font-medium">Aún no hay logotipo.</p>
            <p className="text-muted-foreground">Usa una imagen JPG, PNG o WebP con fondo blanco o transparente.</p>
          </div>
          {choose('Elegir imagen')}
        </div>
      )}
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <p role="status" className="text-muted-foreground empty:hidden">{status}</p>
      <Section title="Así se ve el encabezado" action={hasLogo && (
        <div className="flex gap-2">
          <Button type="button" variant="ghost" disabled={task !== null} onClick={() => void run('remove', () => saveLogo(null))}>{task === 'remove' ? 'Quitando…' : 'Quitar'}</Button>
          {choose('Cambiar imagen')}
        </div>
      )}>
        {children}
      </Section>
    </>
  );
}
