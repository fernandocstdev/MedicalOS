'use client';

import { ChevronLeftIcon, ChevronRightIcon, ListFilterIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Popover } from 'radix-ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PatientStatusChip } from '@/components/patient-status';
import { PersonAvatar } from '@/components/person-avatar';
import { TagChip, TagDot } from '@/components/tag-chip';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { formatDate, PATIENT_FILTERS, SEX_LABELS, type PatientFilter, type PatientTagRef, type Sex } from '@/lib/patients';
import { cn } from '@/lib/utils';
import { listPatients } from './actions';
import type { PatientList, PatientRow } from './load-list';
import { listQuery } from './panel-link';

interface Props {
  /** Primera página, sin filtros */
  initial:        PatientList;
  /** Etiquetas de la clínica; vacías para quien no puede filtrar por ellas */
  tags:           PatientTagRef[];
  canOpenRecords: boolean;
  /** La ficha o uno de sus historiales */
  children:       ReactNode;
}

type Changes = Partial<Record<PatientFilter | 'q' | 'page', string>>;

/** Cambia la lista sin navegar: la ficha abierta se queda como está y no se vuelve a leer. */
function updateList(changes: Changes) {
  const params = new URLSearchParams(window.location.search);
  // Con otro filtro se empieza desde la primera página
  for (const [name, value] of Object.entries({ page: '', ...changes })) {
    if (value) params.set(name, value); else params.delete(name);
  }
  window.history.replaceState(null, '', `${window.location.pathname}${params.size > 0 ? `?${params}` : ''}`);
}

/** Pacientes: la lista a la izquierda y la ficha a la derecha; en pantallas angostas se ve una u otra. */
export function PatientsPanel({ initial, tags, canOpenRecords, children }: Props) {
  const selected = useParams<{ id?: string }>().id;
  const params   = useSearchParams();
  const query    = listQuery(params);
  const [loaded, setLoaded] = useState<{ query: string; list: PatientList } | null>(query ? null : { query: '', list: initial });
  const [failed, setFailed] = useState<string>();
  const box = useRef<HTMLDivElement>(null);

  // `initial` cambia cuando se registra, edita o da de baja a alguien: la lista filtrada también se pide de nuevo
  useEffect(() => {
    if (!query) { setLoaded({ query: '', list: initial }); return; }
    let stale = false;
    listPatients(query).then(
      (list) => { if (!stale) { setLoaded({ query, list }); setFailed(undefined); } },
      () => { if (!stale) setFailed(query); },
    );
    return () => { stale = true; };
  }, [query, initial]);

  const list    = query ? loaded?.list : initial;
  const waiting = query !== '' && loaded?.query !== query && failed !== query;
  // Con otra búsqueda se empieza desde arriba; si el paciente abierto está en la lista, queda a la vista
  useEffect(() => {
    const pane = box.current, row = pane?.querySelector<HTMLElement>('[aria-current]');
    pane?.scrollTo(0, row && row.offsetTop + row.offsetHeight > pane.clientHeight ? row.offsetTop - pane.clientHeight / 3 : 0);
  }, [loaded?.query]);

  return (
    // Se sale del relleno del panel (clinic-shell.tsx). En escritorio mide lo que la ventana y cada zona se desplaza por dentro
    <div className={cn('-mx-4 -mt-5 -mb-8 grid min-w-0 grid-cols-1 overflow-clip rounded-t-2xl text-sm sm:-mx-6 md:-mx-8 md:-my-7 md:rounded-2xl',
      canOpenRecords && 'xl:h-[calc(100svh-1.25rem)] xl:min-h-120 xl:grid-cols-[minmax(0,3fr)_minmax(0,5fr)]')}>
      <section aria-label="Lista de pacientes" className={cn('flex min-h-0 min-w-0 flex-col', selected && canOpenRecords && 'max-xl:hidden', !canOpenRecords && 'mx-auto w-full max-w-3xl')}>
        <header className="flex flex-col gap-3 px-4 pt-4.5 pb-3 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-lg font-semibold tracking-[-0.01em]">Pacientes</h1>
            {canOpenRecords && (
              <Button asChild variant="outline" size="icon"><Link href="/pacientes/nuevo" aria-label="Registrar paciente" title="Registrar paciente"><PlusIcon strokeWidth={1.75} /></Link></Button>
            )}
          </div>
          <Filters params={params} tags={tags} />
          {list?.error && <FieldError>{list.error}. Los filtros no se aplicaron.</FieldError>}
        </header>

        <div ref={box} aria-busy={waiting} className={cn('relative min-h-0 flex-1 overflow-y-auto px-2.5 pb-4 transition-opacity duration-150', waiting && list && 'opacity-60')}>
          {failed === query && query ? (
            <p role="alert" className="px-2.5 py-3 text-destructive">No se pudo cargar la lista. Intenta de nuevo.</p>
          ) : !list ? (
            <p role="status" className="px-2.5 py-3 text-muted-foreground">Buscando…</p>
          ) : list.rows.length === 0 ? (
            <div className="flex flex-col items-start gap-3 px-2.5 py-3">
              <p role="status" className="text-muted-foreground">{query ? 'Ningún paciente coincide.' : 'Aún no hay pacientes registrados.'}</p>
              {!query && canOpenRecords && <Button asChild variant="outline"><Link href="/pacientes/nuevo">Registrar el primero</Link></Button>}
            </div>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {list.rows.map((row) => (
                <li key={row.id}>
                  {canOpenRecords ? (
                    <Link href={`/pacientes/${row.id}${query ? `?${query}` : ''}`} aria-current={row.id === selected ? 'page' : undefined}
                      className={cn(ROW, 'transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current]:bg-secondary')}>
                      <Row row={row} />
                    </Link>
                  ) : <div className={ROW}><Row row={row} /></div>}
                </li>
              ))}
            </ul>
          )}
        </div>

        {list && list.pages > 1 && (
          <nav aria-label="Páginas" className="flex items-center justify-between gap-3 border-t px-4 py-2 text-muted-foreground sm:px-5">
            <span className="tabular-nums">{list.total.toLocaleString('es-MX')} pacientes</span>
            <span className="flex items-center gap-1 tabular-nums">
              <Button variant="ghost" size="icon" aria-label="Página anterior" disabled={waiting || list.page <= 1} onClick={() => updateList({ page: list.page > 2 ? String(list.page - 1) : '' })}><ChevronLeftIcon /></Button>
              {list.page.toLocaleString('es-MX')} de {list.pages.toLocaleString('es-MX')}
              <Button variant="ghost" size="icon" aria-label="Página siguiente" disabled={waiting || list.page >= list.pages} onClick={() => updateList({ page: String(list.page + 1) })}><ChevronRightIcon /></Button>
            </span>
          </nav>
        )}
      </section>

      {/* Sin acceso a fichas, la página regresa a la lista (load.ts) */}
      {!canOpenRecords ? children : (
        <div className={cn('min-h-0 min-w-0 xl:border-l', !selected && 'max-xl:hidden')}>
          {selected ? children : initial.total > 0 && <p className="flex h-full items-center justify-center p-8 text-muted-foreground">Elige un paciente para ver su ficha.</p>}
        </div>
      )}
    </div>
  );
}

/** Etiquetas que caben en un renglón; las demás se ven en la ficha */
const ROW_TAGS = 2;
const ROW = 'flex items-center gap-3 rounded-xl px-2.5 py-2';

function Row({ row }: { row: PatientRow }) {
  return (
    <>
      <PersonAvatar photoUrl={row.photoUrl} initials={row.initials} className="size-8 bg-secondary text-xs" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-medium wrap-anywhere">{row.name}</span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <span className="mr-1 shrink-0">{row.about}</span>
          {row.tags.slice(0, ROW_TAGS).map((tag, index) => <TagChip key={tag.id} name={tag.name} color={tag.color} className={cn('px-1.5 py-0', index === 0 ? 'min-w-0' : 'max-w-20 shrink-0')} />)}
          {row.tags.length > ROW_TAGS && <span className="shrink-0"><span aria-hidden>+{row.tags.length - ROW_TAGS}</span><span className="sr-only">y {row.tags.length - ROW_TAGS} etiquetas más</span></span>}
        </span>
      </span>
      {row.phone && <span className="shrink-0 text-muted-foreground tabular-nums">{row.phone}</span>}
      {/* Casi todos están activos: solo se marca lo que se sale de lo común */}
      {row.status && row.status !== 'ACTIVE' && <PatientStatusChip status={row.status} />}
    </>
  );
}

/** Buscador de la lista y, en un menú aparte, sus filtros. Se aplican al escribir o elegir. */
function Filters({ params, tags }: { params: URLSearchParams; tags: PatientTagRef[] }) {
  const q = params.get('q')?.trim() ?? '';
  const [text, setText] = useState(q);
  const sent  = useRef(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // La dirección también cambia desde fuera: el buscador general o el botón de regresar
  useEffect(() => { if (q !== sent.current) { sent.current = q; setText(q); } }, [q]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const search = (value: string, wait: number) => {
    setText(value);
    clearTimeout(timer.current);
    // Con una pausa corta para no consultar en cada tecla
    timer.current = setTimeout(() => {
      if (value.trim() === sent.current) return;
      sent.current = value.trim();
      updateList({ q: sent.current });
    }, wait);
  };

  const labels: Record<PatientFilter, (value: string) => string> = {
    tagId:          (value) => tags.find((tag) => tag.id === value)?.name ?? 'Etiqueta eliminada',
    sex:            (value) => `Sexo: ${(SEX_LABELS[value as Sex] ?? 'no válido').toLowerCase()}`,
    registeredFrom: (value) => `Desde ${formatDate(value)}`,
    registeredTo:   (value) => `Hasta ${formatDate(value)}`,
  };
  const applied = PATIENT_FILTERS.flatMap((name) => { const value = params.get(name); return value ? [{ name, value }] : []; });
  const appliedTag = tags.find((tag) => tag.id === params.get('tagId'));
  const field   = (name: PatientFilter) => ({
    id: name, value: params.get(name) ?? '',
    onChange: ({ target }: { target: { value: string } }) => updateList({ [name]: target.value }),
  });

  return (
    <>
      <div role="search" className="flex h-9 items-center gap-2 rounded-lg bg-muted pr-0.5 pl-3 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring pointer-coarse:h-11">
        <SearchIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        <input type="search" value={text} maxLength={100} placeholder="Filtrar esta lista" aria-label="Filtrar la lista de pacientes" autoComplete="off"
          title="Por nombre, teléfono, correo, CURP o expediente"
          onChange={(event) => search(event.target.value, 250)} onKeyDown={(event) => { if (event.key === 'Enter') search(text, 0); }}
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-ellipsis outline-none placeholder:text-muted-foreground md:text-sm" />
        <Popover.Root>
          <Popover.Trigger asChild>
            <Button type="button" variant="ghost" size="icon" title="Filtros" aria-label={applied.length > 0 ? `Filtros: ${applied.length} aplicados` : 'Filtros'} className={cn('rounded-md', applied.length > 0 && 'text-foreground')}>
              <ListFilterIcon strokeWidth={1.75} />
            </Button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content align="end" sideOffset={8} collisionPadding={12} aria-label="Filtros"
              className="z-50 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-4 rounded-xl border bg-popover p-4 text-popover-foreground shadow-sm outline-none">
              {tags.length > 0 && (
                <Field>
                  <FieldLabel htmlFor="tagId">Etiqueta</FieldLabel>
                  <NativeSelect {...field('tagId')} className="w-full">
                    <NativeSelectOption value="">Todas</NativeSelectOption>
                    {tags.map((tag) => <NativeSelectOption key={tag.id} value={tag.id}>{tag.name}</NativeSelectOption>)}
                  </NativeSelect>
                </Field>
              )}
              <Field>
                <FieldLabel htmlFor="sex">Sexo</FieldLabel>
                <NativeSelect {...field('sex')} className="w-full">
                  <NativeSelectOption value="">Todos</NativeSelectOption>
                  {(Object.keys(SEX_LABELS) as Sex[]).map((sex) => <NativeSelectOption key={sex} value={sex}>{SEX_LABELS[sex]}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="registeredFrom">Registrado desde</FieldLabel>
                <DateFilter {...field('registeredFrom')} />
              </Field>
              <Field>
                <FieldLabel htmlFor="registeredTo">Registrado hasta</FieldLabel>
                <DateFilter {...field('registeredTo')} />
              </Field>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>
      {applied.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {applied.map(({ name, value }) => (
            <button key={name} type="button" aria-label={`Quitar filtro: ${labels[name](value)}`} onClick={() => updateList({ [name]: '' })}
              className="flex h-7 max-w-full items-center gap-1.5 rounded-lg bg-secondary pr-2 pl-2.5 text-xs font-medium text-accent-foreground outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-9">
              {name === 'tagId' && appliedTag && <TagDot color={appliedTag.color} />}
              <span className="truncate">{labels[name](value)}</span><XIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** Se aplica al salir del campo o con Enter: mientras se escribe el año, el navegador ya manda fechas como 0002. */
function DateFilter({ id, value, onChange }: { id: string; value: string; onChange: (event: { target: { value: string } }) => void }) {
  return (
    <Input key={value} id={id} type="date" defaultValue={value} onBlur={(event) => { if (event.target.value !== value) onChange(event); }}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
  );
}
