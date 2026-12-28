'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

interface Props {
  /** Enlace temporal; sin él se ven las iniciales */
  photoUrl?: string | null;
  /** Lo que se ve sin fotografía, o si no carga (el enlace dura unos minutos) */
  initials: string;
  /** Tamaño del círculo y del texto; también cambia los colores de las iniciales */
  className?: string;
}

/** Fotografía redonda de una persona, o sus iniciales. Decorativa: el nombre va siempre al lado. */
export function PersonAvatar({ photoUrl, initials, className }: Props) {
  const [broken, setBroken] = useState<string>();
  const shape = cn('shrink-0 rounded-full', className);

  return photoUrl && photoUrl !== broken ? (
    // Enlace temporal de otro origen: next/image lo guardaría en su caché
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photoUrl} alt="" onError={() => setBroken(photoUrl)} className={cn(shape, 'border object-cover')}
      // Si falló antes de que React tomara la página, onError ya no llega
      ref={(image) => { if (image?.complete && image.naturalWidth === 0) setBroken(photoUrl); }} />
  ) : (
    <span aria-hidden className={cn('flex items-center justify-center bg-muted font-medium text-muted-foreground uppercase', shape)}>{initials}</span>
  );
}
