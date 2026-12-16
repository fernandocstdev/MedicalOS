'use client';

import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { useActionState, useState, useTransition } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { PatientTag } from '@/lib/patients';
import { createTag, deleteTag, renameTag, type TagFormState } from './actions';

const MAX_LENGTH = 40;
const patientsText = (count: number) => `${count} paciente${count === 1 ? '' : 's'}`;

/** Etiquetas de la clínica: renombrar, eliminar y agregar. */
export function Tags({ tags }: { tags: PatientTag[] }) {
  const [state, formAction, pending] = useActionState<TagFormState, FormData>(createTag, {});
  return (
    <div className="flex flex-col gap-4">
      {tags.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin etiquetas. Crea la primera, por ejemplo “Seguro de gastos médicos” o “Convenio empresa”.</p>
      ) : (
        <ul className="flex flex-col divide-y">{tags.map((tag) => <TagRow key={`${tag.id}-${tag.name}`} tag={tag} />)}</ul>
      )}
      <form action={formAction} key={state.savedAt ?? state.name ?? ''} noValidate className="border-t pt-4">
        <Field data-invalid={state.error ? true : undefined}>
          <FieldLabel htmlFor="tag-name">Agregar etiqueta</FieldLabel>
          <div className="flex gap-2">
            <Input id="tag-name" name="name" maxLength={MAX_LENGTH} defaultValue={state.name ?? ''} autoComplete="off"
              aria-invalid={state.error ? true : undefined} aria-describedby={state.error ? 'tag-name-error' : undefined} className="sm:max-w-xs" />
            <Button type="submit" variant="outline" disabled={pending}><PlusIcon /> {pending ? 'Agregando…' : 'Agregar'}</Button>
          </div>
          {state.error && <FieldError id="tag-name-error">{state.error}</FieldError>}
        </Field>
      </form>
    </div>
  );
}

function TagRow({ tag }: { tag: PatientTag }) {
  const [name, setName] = useState(tag.name);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<{ error?: string }>) => startTransition(async () => setError((await action()).error));
  const renamed = name.trim() !== tag.name;

  return (
    <li className="flex flex-col gap-1 py-2">
      <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); if (renamed) run(() => renameTag(tag.id, name)); }}>
        <Input value={name} maxLength={MAX_LENGTH} aria-label={`Nombre de ${tag.name}`} onChange={(event) => setName(event.target.value)}
          aria-invalid={error ? true : undefined} className="min-w-0 flex-1 sm:max-w-xs" />
        <Link href={`/pacientes?tagId=${tag.id}`} className="text-sm text-muted-foreground tabular-nums hover:text-foreground hover:underline">
          {patientsText(tag.patients)}
        </Link>
        <div className="ml-auto flex gap-1">
          {renamed && <Button type="submit" size="sm" disabled={pending}>Guardar</Button>}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" size="sm" disabled={pending}>Eliminar</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Eliminar “{tag.name}”?</AlertDialogTitle>
                <AlertDialogDescription>
                  {tag.patients > 0 ? `Se quitará de ${patientsText(tag.patients)}. ` : ''}No se puede deshacer.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => run(() => deleteTag(tag.id))}>Eliminar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </li>
  );
}
