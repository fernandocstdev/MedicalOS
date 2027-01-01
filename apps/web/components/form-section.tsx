import type { ReactNode } from 'react';

/** Encabezado de un formulario largo, con sus botones. Fijo arriba: en el celular se guarda sin tener que regresar. */
export function FormHeader({ title, description, children }: { title: ReactNode; description?: ReactNode; /** Cancelar y guardar */ children: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 -mx-4 -mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-t-2xl bg-panel px-4 py-4 sm:-mx-6 sm:px-6 md:-mx-8 md:-mt-7 md:px-8 md:pt-7 md:pb-5">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-balance wrap-anywhere">{title}</h1>
        {description && <p className="wrap-anywhere text-muted-foreground">{description}</p>}
      </div>
      <div className="flex gap-2">{children}</div>
    </header>
  );
}

/** Apartado de un formulario largo: de qué trata a la izquierda y sus campos, en dos columnas, a la derecha. */
export function FormSection({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <fieldset className="grid min-w-0 gap-x-8 gap-y-4 border-t py-6 md:grid-cols-[15.5rem_minmax(0,42.5rem)]">
      <div>
        <legend className="contents"><span className="font-semibold">{title}</span></legend>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="grid min-w-0 content-start gap-x-3.5 gap-y-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
