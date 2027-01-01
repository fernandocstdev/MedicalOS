'use client';

import { Button } from '@/components/ui/button';

/**
 * Contenido de las pantallas de error al cargar. En producción Next oculta el detalle del error,
 * así que el mensaje cubre los casos comunes: un fallo momentáneo o el límite de solicitudes (429).
 */
export function LoadError({ digest, retry }: { digest?: string; retry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 pt-1.5 text-center text-sm">
      <p className="max-w-md text-muted-foreground">
        Puede ser un problema momentáneo, o que se hicieron demasiadas solicitudes seguidas.
        Espera un momento e intenta de nuevo.
      </p>
      <Button onClick={() => retry()}>Reintentar</Button>
      {digest && <p className="text-xs text-subtle-foreground">Referencia: {digest}</p>}
    </div>
  );
}
