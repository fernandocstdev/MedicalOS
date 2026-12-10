'use client';

import { LoadError } from '@/components/load-error';

/** Error fuera de una página: p. ej. el layout de la clínica no pudo cargar la sesión (`/me`). */
export default function RootError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-svh max-w-lg flex-col justify-center px-6">
      <h1 className="text-center text-[28px] leading-tight font-semibold tracking-tight">No se pudo cargar MedicalOS</h1>
      <LoadError digest={error.digest} retry={retry} />
    </main>
  );
}
