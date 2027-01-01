'use client';

import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { TableCell, TableRow } from '@/components/ui/table';
import type { PatientTag } from '@/lib/patients';
import { NameEditor } from '../../name-editor';
import { SettingsHeader, SettingsTable } from '../../settings-parts';
import { createTag, deleteTag, renameTag } from './actions';

const MAX_LENGTH = 40;
const patientsText = (count: number) => `${count} paciente${count === 1 ? '' : 's'}`;

/** Etiquetas de la clínica: agregar, renombrar y eliminar. */
export function Tags({ tags }: { tags: PatientTag[] }) {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <SettingsHeader
        title="Etiquetas"
        description="Para organizar y filtrar pacientes. No las uses para diagnósticos ni otra información médica."
        actions={<Button id="add-tag" type="button" disabled={adding} onClick={() => setAdding(true)}><PlusIcon /> Agregar etiqueta</Button>}
      />
      {adding && <NameEditor label="Nombre de la etiqueta" maxLength={MAX_LENGTH} placeholder="Convenio empresa" submit="Agregar" onSave={createTag} onClose={() => setAdding(false)} returnTo="add-tag" />}
      {tags.length === 0 ? !adding && (
        <p className="text-muted-foreground">Aún no hay etiquetas. Crea la primera, por ejemplo “Seguro de gastos médicos” o “Convenio empresa”.</p>
      ) : (
        <SettingsTable columns={[{ label: 'Etiqueta', className: 'w-3/5' }, { label: 'Pacientes' }, { label: <span className="sr-only">Acciones</span> }]}>
          {tags.map((tag) => <TagRow key={tag.id} tag={tag} />)}
        </SettingsTable>
      )}
    </>
  );
}

function TagRow({ tag }: { tag: PatientTag }) {
  const [editing, setEditing] = useState(false);
  const [error, setError]     = useState<string>();
  const [pending, startTransition] = useTransition();

  if (editing) {
    return (
      <TableRow>
        <TableCell colSpan={3}>
          <NameEditor label={`Nombre de ${tag.name}`} initial={tag.name} maxLength={MAX_LENGTH} submit="Guardar" onSave={(name) => renameTag(tag.id, name)} onClose={() => setEditing(false)} returnTo={`rename-${tag.id}`} />
        </TableCell>
      </TableRow>
    );
  }
  return (
    <TableRow>
      <TableCell>
        <span className="font-medium">{tag.name}</span>
        {error && <span role="alert" className="block text-destructive">{error}</span>}
      </TableCell>
      <TableCell className="tabular-nums">
        {tag.patients > 0
          ? <Link href={`/pacientes?tagId=${tag.id}`} aria-label={`Ver ${patientsText(tag.patients)} con ${tag.name}`} className="link">{tag.patients}</Link>
          : tag.patients}
      </TableCell>
      <TableCell>
        <div className="-mr-2 flex justify-end">
          <Button id={`rename-${tag.id}`} type="button" variant="ghost" size="icon" aria-label={`Cambiar nombre de ${tag.name}`} title="Cambiar nombre" disabled={pending} onClick={() => setEditing(true)}><PencilIcon strokeWidth={1.75} /></Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={`Eliminar ${tag.name}`} title="Eliminar" disabled={pending}><Trash2Icon strokeWidth={1.75} /></Button>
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
                <AlertDialogAction variant="destructive" onClick={() => startTransition(async () => setError((await deleteTag(tag.id)).error))}>Eliminar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </TableCell>
    </TableRow>
  );
}
