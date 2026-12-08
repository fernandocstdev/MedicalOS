'use client';

import { LoadError } from '@/components/load-error';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';

/** Error al cargar una página de la clínica: se muestra dentro del marco de la app. */
export default function ClinicError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <>
      <PageHeader title="No se pudo cargar esta página" />
      <Card>
        <CardContent><LoadError digest={error.digest} retry={retry} /></CardContent>
      </Card>
    </>
  );
}
