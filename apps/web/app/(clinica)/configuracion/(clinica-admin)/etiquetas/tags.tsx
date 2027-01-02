'use client';

import { CheckIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, useTransition } from 'react';
import { PATIENT_TAG_COLORS, type PatientTagColor } from '@medicalos/types';
import { TagChip, TagDot } from '@/components/tag-chip';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { TableCell, TableRow } from '@/components/ui/table';
import { TAG_COLOR_LABELS, type PatientTag } from '@/lib/patients';
import { NameEditor } from '../../name-editor';
import { SettingsHeader, SettingsTable } from '../../settings-parts';
import { createTag, deleteTag, updateTag } from './actions';

const MAX_LENGTH = 40;
const patientsText = (count: number) => `${count} paciente${count === 1 ? '' : 's'}`;

/** Etiquetas de la clínica: agregar, cambiar nombre o color y eliminar. */
export function Tags({ tags }: { tags: PatientTag[] }) {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <SettingsHeader
        title="Etiquetas"
        description="Para organizar y filtrar pacientes. No las uses para diagnósticos ni otra información médica."
        actions={<Button id="add-tag" type="button" disabled={adding} onClick={() => setAdding(true)}><PlusIcon /> Agregar etiqueta</Button>}
      />
      {adding && <TagEditor onSave={createTag} onClose={() => setAdding(false)} returnTo="add-tag" />}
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

interface EditorProps {
  tag?:     PatientTag;
  onSave:   (input: { name: string; color: PatientTagColor }) => Promise<{ error?: string }>;
  onClose:  () => void;
  returnTo: string;
}

/** Nombre y color. El color elegido también se lee: no todos los distinguen. */
function TagEditor({ tag, onSave, onClose, returnTo }: EditorProps) {
  const group = useId();
  const [color, setColor] = useState<PatientTagColor>(tag?.color ?? 'GRAY');
  return (
    <NameEditor label={tag ? `Nombre de ${tag.name}` : 'Nombre de la etiqueta'} initial={tag?.name} maxLength={MAX_LENGTH} placeholder="Convenio empresa"
      submit={tag ? 'Guardar' : 'Agregar'} changed={color !== tag?.color} onSave={(name) => onSave({ name, color })} onClose={onClose} returnTo={returnTo}>
      <fieldset className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
        <legend className="sr-only">Color de la etiqueta</legend>
        {PATIENT_TAG_COLORS.map((option) => (
          <label key={option} title={TAG_COLOR_LABELS[option]} className="relative flex size-7 cursor-pointer items-center justify-center rounded-full has-checked:ring-2 has-checked:ring-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ring pointer-coarse:size-10">
            <input type="radio" name={group} value={option} checked={color === option} onChange={() => setColor(option)} aria-label={TAG_COLOR_LABELS[option]} className="peer absolute inset-0 cursor-pointer opacity-0" />
            <TagDot color={option} className="size-5 pointer-coarse:size-7" />
            <CheckIcon aria-hidden className="pointer-events-none absolute size-3.5 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} />
          </label>
        ))}
        <span aria-hidden className="ml-1 text-muted-foreground">{TAG_COLOR_LABELS[color]}</span>
      </fieldset>
    </NameEditor>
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
          <TagEditor tag={tag} onSave={(input) => updateTag(tag.id, input)} onClose={() => setEditing(false)} returnTo={`edit-${tag.id}`} />
        </TableCell>
      </TableRow>
    );
  }
  return (
    <TableRow>
      <TableCell>
        <TagChip name={tag.name} color={tag.color} className="inline-block align-middle whitespace-normal" />
        {error && <span role="alert" className="block text-destructive">{error}</span>}
      </TableCell>
      <TableCell className="tabular-nums">
        {tag.patients > 0
          ? <Link href={`/pacientes?tagId=${tag.id}`} aria-label={`Ver ${patientsText(tag.patients)} con ${tag.name}`} className="link">{tag.patients}</Link>
          : tag.patients}
      </TableCell>
      <TableCell>
        <div className="-mr-2 flex justify-end">
          <Button id={`edit-${tag.id}`} type="button" variant="ghost" size="icon" aria-label={`Editar ${tag.name}`} title="Editar" disabled={pending} onClick={() => setEditing(true)}><PencilIcon strokeWidth={1.75} /></Button>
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
