import type { ReactNode } from 'react';
import { StepActions } from '@/components/onboarding-shell';
import { Card, CardContent, CardFooter } from '@/components/ui/card';

/**
 * Campos y botones de un formulario que se usa en Configuración y en la configuración inicial: en tarjeta,
 * o con `nav`, suelto en el panel del paso y con sus botones en la misma fila que regresar y saltar.
 */
export function FormFrame({ nav, actions, children }: { nav?: ReactNode; actions: ReactNode; children: ReactNode }) {
  if (nav) return <div className="flex flex-col gap-5 text-sm">{children}<StepActions nav={nav}>{actions}</StepActions></div>;
  return (
    <Card>
      <CardContent className="flex flex-col gap-5">{children}</CardContent>
      <CardFooter className="justify-end gap-2 border-t">{actions}</CardFooter>
    </Card>
  );
}
