import { useEffect, useRef, type ReactNode } from 'react';
import { StepActions } from '@/components/onboarding-shell';

interface Props {
  /** Configuración inicial: regresar y saltar, en la misma fila que los botones */
  nav?:     ReactNode;
  actions:  ReactNode;
  /** Errores por campo de la última respuesta: el foco va al primero */
  errors?:  Record<string, string>;
  children: ReactNode;
}

/** Campos y botones de un formulario, sin tarjeta. Se usa en Configuración y en la configuración inicial. */
export function FormFrame({ nav, actions, errors, children }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => { if (errors) frame.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(); }, [errors]);
  return (
    <div ref={frame} className="flex flex-col gap-5 text-sm">
      {children}
      {nav ? <StepActions nav={nav}>{actions}</StepActions> : <div className="flex flex-wrap justify-end gap-2">{actions}</div>}
    </div>
  );
}
