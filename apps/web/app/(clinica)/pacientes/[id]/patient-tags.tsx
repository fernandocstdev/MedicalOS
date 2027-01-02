'use client';

import { CheckIcon, TagIcon } from 'lucide-react';
import Link from 'next/link';
import { DropdownMenu } from 'radix-ui';
import { useState, useTransition } from 'react';
import { TagChip, TagDot } from '@/components/tag-chip';
import { Button } from '@/components/ui/button';
import type { PatientTagRef } from '@/lib/patients';
import { setPatientTags } from '../actions';

interface Props {
  patientId: string;
  tags:      PatientTagRef[];
  /** Todas las de la clínica */
  catalog:   PatientTagRef[];
  /** Puede crear etiquetas (administrador) */
  canManage: boolean;
}

/** Etiquetas del paciente. Se eligen en el menú y se guardan una sola vez, al cerrarlo. */
export function PatientTags({ patientId, tags, catalog, canManage }: Props) {
  const [selected, setSelected] = useState(() => tags.map((tag) => tag.id));
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const save = () => {
    const before = tags.map((tag) => tag.id);
    if (selected.length === before.length && selected.every((id) => before.includes(id))) return;
    startTransition(async () => {
      const result = await setPatientTags(patientId, selected);
      setError(result.error);
      if (result.error) setSelected(before);
    });
  };

  // Sin etiquetas en la clínica, solo el administrador puede hacer algo
  if (catalog.length === 0 && !canManage) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      {catalog.filter((tag) => selected.includes(tag.id)).map((tag) => <TagChip key={tag.id} name={tag.name} color={tag.color} />)}
      {catalog.length === 0 ? (
        <Button asChild variant="ghost" size="sm"><Link href="/configuracion/etiquetas"><TagIcon /> Crear etiquetas</Link></Button>
      ) : (
        <DropdownMenu.Root onOpenChange={(open) => { if (!open) save(); }}>
          <DropdownMenu.Trigger asChild>
            <Button variant="ghost" size="sm" disabled={pending}><TagIcon /> {pending ? 'Guardando…' : 'Etiquetas'}</Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="start" sideOffset={4}
              className="z-50 max-h-72 w-64 overflow-y-auto rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-sm">
              {catalog.map((tag) => (
                <DropdownMenu.CheckboxItem key={tag.id} checked={selected.includes(tag.id)}
                  // Deja el menú abierto para elegir varias
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={(checked) => setSelected(checked ? [...selected, tag.id] : selected.filter((id) => id !== tag.id))}
                  className="flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm outline-none data-highlighted:bg-muted pointer-coarse:min-h-11">
                  <span className="flex size-4 shrink-0 items-center justify-center rounded-sm border border-muted-foreground/60">
                    <DropdownMenu.ItemIndicator><CheckIcon aria-hidden className="size-3.5 text-primary" /></DropdownMenu.ItemIndicator>
                  </span>
                  <TagDot color={tag.color} />
                  <span className="min-w-0 truncate">{tag.name}</span>
                </DropdownMenu.CheckboxItem>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
