'use client';

import { CameraIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PHOTO_CONTENT_TYPES } from '@medicalos/types';
import { Button } from '@/components/ui/button';
import { PHOTO_UNREADABLE, squarePhoto } from './photo-upload';

interface Props {
  photo:    Blob | null;
  onChange: (photo: Blob | null) => void;
  disabled: boolean;
}

/** Fotografía opcional al registrar: se elige y se ve aquí, y se sube cuando el paciente ya existe. */
export function PhotoField({ photo, onChange, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError]     = useState<string>();
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => { setPreview(null); URL.revokeObjectURL(url); };
  }, [photo]);

  const choose = async (file: File) => {
    const square = await squarePhoto(file).catch(() => null);
    setError(square ? undefined : PHOTO_UNREADABLE);
    if (square) onChange(square);
  };

  return (
    <div role="group" aria-label="Fotografía" className="flex items-center gap-4">
      {/* Sin name: la imagen no viaja con el formulario */}
      <input ref={input} type="file" accept={PHOTO_CONTENT_TYPES.join(',')} hidden
        onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void choose(file); }} />
      <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-muted-foreground">
        {preview
          // eslint-disable-next-line @next/next/no-img-element -- vista previa local
          ? <img src={preview} alt="Fotografía elegida" className="size-full object-cover" />
          : <CameraIcon aria-hidden className="size-6" strokeWidth={1.75} />}
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
            {photo ? 'Cambiar fotografía' : 'Agregar fotografía'}
          </Button>
          {photo && <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(null)}>Quitar</Button>}
        </div>
        {error
          ? <p role="alert" className="text-sm text-destructive">{error}</p>
          : <p className="text-sm text-muted-foreground">Opcional. JPG, PNG o WebP</p>}
      </div>
    </div>
  );
}
