'use client';

import { ChevronRightIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface NoticeLink { id: string; title: string }

/**
 * La última sección que ya pasó la línea de lectura. La línea baja del borde de arriba al de abajo conforme avanza la
 * página: así también se marcan las secciones del final, que no alcanzan a llegar arriba.
 */
function currentSection(links: NoticeLink[]): string | undefined {
  const { scrollTop, clientHeight, scrollHeight } = document.documentElement;
  const line = clientHeight * Math.min(1, scrollTop / Math.max(1, scrollHeight - clientHeight));
  return links.findLast(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line)?.id ?? links[0]?.id;
}

/** Índice del aviso al lado del texto, con la sección que se está leyendo marcada. */
export function NoticeIndex({ links }: { links: NoticeLink[] }) {
  const [current, setCurrent] = useState<string | undefined>(links[0]?.id);
  // Tras elegir una sección manda la elección, aunque la página no alcance a dejarla arriba
  const chosen = useRef(false);

  useEffect(() => {
    const update = () => {
      if (chosen.current) chosen.current = false;
      else setCurrent(currentSection(links));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [links]);

  return (
    <nav aria-label="Secciones del aviso">
      <ul>
        {links.map(({ id, title }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={current === id ? 'location' : undefined}
              onClick={() => { chosen.current = true; setCurrent(id); }}
              className="block rounded-sm py-1.5 text-muted-foreground transition-colors hover:text-foreground aria-[current]:font-semibold aria-[current]:text-foreground"
            >
              {title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** El mismo índice en tablet y móvil: cerrado, antes del texto. */
export function NoticeIndexMenu({ links }: { links: NoticeLink[] }) {
  return (
    <details className="group mb-7 rounded-xl bg-muted px-4 lg:hidden print:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-medium [&::-webkit-details-marker]:hidden">
        Secciones del aviso
        <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
      </summary>
      <ul>
        {links.map(({ id, title }) => (
          <li key={id} className="border-t">
            <a href={`#${id}`} className="flex min-h-11 items-center py-2">{title}</a>
          </li>
        ))}
      </ul>
    </details>
  );
}
