'use client';

import { ListFilterIcon, SearchIcon } from 'lucide-react';
import Form from 'next/form';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { SEX_LABELS, type PatientTagRef, type Sex } from '@/lib/patients';

export type PatientFilters = Record<'tagId' | 'sex' | 'registeredFrom' | 'registeredTo', string>;

interface Props {
  q:       string;
  filters: PatientFilters;
  /** Cuántos filtros se están aplicando */
  applied: number;
  /** Etiquetas de la clínica; vacías para quien no puede filtrar por ellas */
  tags:    PatientTagRef[];
}

/** Buscador de la lista y, en un menú aparte, sus filtros. Todo viaja en la URL con un solo envío. */
export function PatientSearch({ q, filters, applied, tags }: Props) {
  const [open, setOpen] = useState(false);
  // Se conserva aunque se cierre el menú: "Buscar" también aplica lo que se haya elegido
  const [draft, setDraft] = useState(filters);
  const field = (name: keyof PatientFilters) => ({
    id: name, value: draft[name],
    onChange: ({ target }: { target: { value: string } }) => setDraft((current) => ({ ...current, [name]: target.value })),
  });

  return (
    <Form action="/pacientes" role="search" onSubmit={() => setOpen(false)} className="flex min-w-0 flex-1 basis-96 gap-2 sm:max-w-2xl">
      {/* Ícono, texto y botón en fila, sin encimarlos: ninguno puede salirse del campo */}
      <div className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-transparent bg-muted/60 pr-1 pl-3 transition-colors has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/50 dark:bg-muted">
        <SearchIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        <Input type="search" name="q" defaultValue={q} maxLength={100} placeholder="Buscar por nombre, teléfono, CURP o número de expediente" aria-label="Buscar pacientes"
          className="h-full flex-1 border-0 bg-transparent px-0 text-ellipsis focus-visible:ring-0 dark:bg-transparent" />
        <Button type="submit" variant="ghost" size="sm" className="rounded-md bg-card text-foreground shadow-xs dark:bg-input">Buscar</Button>
      </div>
      {Object.entries(draft).map(([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />)}

      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <Button type="button" variant="ghost" size="lg" className="bg-muted/60 px-3 dark:bg-muted">
            <ListFilterIcon strokeWidth={1.75} />
            <span className="max-sm:sr-only">Filtros</span>
            {applied > 0 && <span className="rounded-md bg-secondary px-1.5 text-xs leading-5 text-accent-foreground tabular-nums">{applied}</span>}
          </Button>
        </Popover.Trigger>
        {/* Sin Portal: los campos quedan dentro del formulario y Enter también lo envía */}
        <Popover.Content align="end" sideOffset={8} collisionPadding={12} aria-label="Filtros"
          className="z-50 flex w-88 max-w-[calc(100vw-1.5rem)] flex-col gap-4 rounded-xl border bg-popover p-4 text-popover-foreground shadow-sm outline-none">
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
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="registeredFrom">Registrado desde</FieldLabel>
              <Input {...field('registeredFrom')} type="date" max={draft.registeredTo || undefined} />
            </Field>
            <Field>
              <FieldLabel htmlFor="registeredTo">Registrado hasta</FieldLabel>
              <Input {...field('registeredTo')} type="date" min={draft.registeredFrom || undefined} />
            </Field>
          </div>
          <Button type="submit" className="self-end">Aplicar filtros</Button>
        </Popover.Content>
      </Popover.Root>
    </Form>
  );
}
