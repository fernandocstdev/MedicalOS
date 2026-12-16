import type { ReactNode } from 'react';

interface Props {
  title:        ReactNode;
  description?: ReactNode;
  actions?:     ReactNode;
  /** Imagen a la izquierda del título (la fotografía del paciente) */
  media?:       ReactNode;
}

/** Encabezado de cada pantalla: título, subtítulo opcional y acciones a la derecha. */
export function PageHeader({ title, description, actions, media }: Props) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className={media ? 'flex items-center gap-4' : undefined}>
        {media}
        <div>
          <h1 className="text-2xl leading-tight font-medium tracking-[-0.03em] text-balance sm:text-[28px]">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
