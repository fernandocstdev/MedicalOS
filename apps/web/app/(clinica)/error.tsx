'use client';

import { LoadError } from '@/components/load-error';

/** Error al cargar una página de la clínica: se muestra dentro del marco de la app. */
export default function ClinicError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className="flex flex-col items-center py-16">
      <h1 className="text-lg font-semibold">No se pudo cargar esta página</h1>
      <LoadError digest={error.digest} retry={retry} />
    </div>
  );
}
