import type { ReactNode } from 'react';

interface Props {
  title:        ReactNode;
  description?: ReactNode;
  actions?:     ReactNode;
}

/** Encabezado de cada pantalla: título, subtítulo opcional y acciones a la derecha. */
export function PageHeader({ title, description, actions }: Props) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-[28px] leading-tight font-medium tracking-[-0.03em] text-balance sm:text-[32px]">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
