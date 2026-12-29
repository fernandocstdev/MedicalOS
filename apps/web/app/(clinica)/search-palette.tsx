'use client';

import { SearchIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { canSearchPatients, formatPhone, type PatientRef } from '@/lib/patients';
import { cn } from '@/lib/utils';
import { searchPatients } from './pacientes/actions';

interface Props {
  open:           boolean;
  onOpenChange:   (open: boolean) => void;
  /** Quien no abre fichas (contador) busca en la lista de pacientes */
  canOpenRecords: boolean;
}

/** Buscar un paciente desde cualquier pantalla (⌘K): se elige con las flechas y Enter abre su ficha. */
export function SearchPalette({ open, onOpenChange, ...props }: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/25 print:hidden" />
        <Dialog.Content aria-describedby={undefined}
          className="fixed top-[12svh] left-1/2 z-50 w-[min(32.5rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl bg-popover text-sm text-popover-foreground shadow-[0_16px_48px_rgb(0_0_0/0.2)] outline-none dark:border print:hidden">
          <Dialog.Title className="sr-only">Buscar paciente</Dialog.Title>
          {/* Se monta al abrir: cada búsqueda empieza en blanco */}
          <PatientFinder {...props} onDone={() => onOpenChange(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const LIST = 'search-palette-options';

function PatientFinder({ canOpenRecords, onDone }: { canOpenRecords: boolean; onDone: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  // Lo último que se encontró y para qué texto: así se sabe si la búsqueda actual sigue en camino
  const [found, setFound] = useState<{ query: string; items: PatientRef[]; failed?: boolean }>({ query: '', items: [] });
  const text       = query.trim();
  const searchable = canOpenRecords && canSearchPatients(query);

  // Con una pausa corta para no consultar en cada tecla
  useEffect(() => {
    if (!searchable) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const result = await searchPatients(text).then((items) => ({ query: text, items }), () => ({ query: text, items: [], failed: true }));
      if (!stale) { setFound(result); setActive(0); }
    }, 200);
    return () => { stale = true; clearTimeout(timer); };
  }, [text, searchable]);

  const waiting = searchable && found.query !== text;
  const people  = searchable ? found.items : [];
  const options = [
    ...people.map((person) => ({ key: person.id, href: `/pacientes/${person.id}`, label: `${person.firstName} ${person.lastName}`, hint: formatPhone(person.phone) })),
    ...(text ? [{ key: 'list', href: `/pacientes?${new URLSearchParams({ q: text })}`, label: `Buscar “${text}” en Pacientes`, hint: '' }] : []),
  ];
  const current = Math.min(active, options.length - 1);
  const go = (href: string) => { onDone(); router.push(href); };

  const onKeyDown = (event: KeyboardEvent) => {
    // Enter también confirma lo que se escribe con acentos o con otro teclado
    if (event.nativeEvent.isComposing || options.length === 0) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      setActive((current + step + options.length) % options.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      // Los resultados de lo que se escribió antes no se abren por accidente
      go(waiting ? options[options.length - 1].href : options[current].href);
    }
  };

  return (
    <>
      <label className={cn('flex h-12 items-center gap-2.5 px-4 text-muted-foreground', options.length > 0 && 'border-b')}>
        <SearchIcon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
        <input autoFocus value={query} maxLength={100} autoComplete="off" spellCheck={false} onChange={({ target }) => { setQuery(target.value); setActive(0); }} onKeyDown={onKeyDown}
          role="combobox" aria-expanded={options.length > 0} aria-controls={LIST} aria-activedescendant={options.length > 0 ? `${LIST}-${current}` : undefined}
          aria-label="Buscar paciente" placeholder="Nombre, teléfono o expediente"
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-foreground outline-none placeholder:text-muted-foreground md:text-sm" />
      </label>
      <ul id={LIST} role="listbox" aria-label="Pacientes encontrados" className={cn('max-h-[50svh] overflow-y-auto p-1.5', options.length === 0 && 'hidden')}>
        {options.map(({ key, href, label, hint }, index) => (
          <li key={key} id={`${LIST}-${index}`} role="option" aria-selected={index === current} onClick={() => go(href)} onPointerMove={() => setActive(index)}
            className={cn('flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 pointer-coarse:min-h-11', index === current && 'bg-muted')}>
            <span className={cn('min-w-0 flex-1 wrap-anywhere', key === 'list' ? 'text-muted-foreground' : 'font-medium')}>{label}</span>
            {hint && <span className="shrink-0 text-muted-foreground tabular-nums">{hint}</span>}
          </li>
        ))}
      </ul>
      <p role="status" className={cn('px-4 text-xs text-muted-foreground', searchable && (waiting || people.length === 0) && 'pb-3')}>
        {!searchable ? '' : waiting ? 'Buscando…' : found.failed ? 'No se pudo buscar. Intenta de nuevo.' : people.length === 0 ? 'Ningún paciente coincide.' : <span className="sr-only">{people.length} encontrados</span>}
      </p>
    </>
  );
}
