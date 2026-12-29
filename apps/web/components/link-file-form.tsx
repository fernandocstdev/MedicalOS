'use client';

import { UploadIcon } from 'lucide-react';
import { useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { FILE_CONTENT_TYPES, MAX_FILE_BYTES, MAX_FILE_NAME, type PatientFileCategoryName } from '@medicalos/types';
import { addFile, requestUpload } from '@/app/(clinica)/pacientes/[id]/file-actions';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { putFile, UPLOAD_FAILED } from '@/lib/files';

interface Props {
  patientId:   string;
  /** Consulta a la que se agrega lo que se suba */
  encounterId: string;
  submitLabel: string;
  /** Archivos ya subidos que también sirven */
  candidates:  { id: string; name: string }[];
  /** Tipo y nombre con que se guarda lo que se suba, según lo capturado; un texto si falta algo */
  describe:    (data: FormData) => { category: PatientFileCategoryName; name: string } | string;
  /** Liga el archivo ya guardado; devuelve un mensaje si falla */
  link:        (fileId: string, data: FormData) => Promise<string | null>;
  onCancel?:   () => void;
  /** Lo demás que se pregunta */
  children?:   ReactNode;
}

/** Sube un archivo, o usa uno de la ficha, y lo liga a un documento emitido. */
export function LinkFileForm({ patientId, encounterId, submitLabel, candidates, describe, link, onCancel, children }: Props) {
  const [error, setError]       = useState<string | null>(null);
  const [progress, setProgress] = useState<number>();
  const [pending, startTransition] = useTransition();

  async function upload(file: File, data: FormData, { category, name }: { category: PatientFileCategoryName; name: string }): Promise<string | null> {
    const target = await requestUpload(patientId, { contentType: file.type, size: file.size });
    if (target.error !== undefined) return target.error;
    if (!(await putFile(target.url, file, file.type, setProgress))) return UPLOAD_FAILED;
    const added = await addFile(patientId, { uploadId: target.uploadId, category, name: name.slice(0, MAX_FILE_NAME), encounterId });
    return added.error ?? link(added.id!, data);
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data     = new FormData(event.currentTarget);
    const file     = data.get('file');
    const existing = String(data.get('existing') ?? '');
    const chosen   = file instanceof File && file.size > 0 ? file : null;
    const described = describe(data);
    if (typeof described === 'string') return setError(described);
    if (chosen && existing) return setError('Sube un archivo o elige uno de la ficha, no los dos');
    if (!chosen && !existing) return setError('Elige un archivo');
    setError(null);
    startTransition(async () => {
      if (!chosen) return setError(await link(existing, data));
      setProgress(0);
      try {
        setError(await upload(chosen, data, described));
      } catch {
        setError(UPLOAD_FAILED);
      } finally {
        setProgress(undefined);
      }
    });
  };

  return (
    <form onSubmit={submit} noValidate>
      <fieldset disabled={pending} className="flex flex-col gap-3">
        {children}
        <Field>
          <FieldLabel htmlFor="link-file">Subir archivo</FieldLabel>
          <Input id="link-file" name="file" type="file" accept={FILE_CONTENT_TYPES.join(',')} aria-describedby="link-file-hint" onChange={() => setError(null)} />
          <FieldDescription id="link-file-hint">PDF, JPG, PNG o WebP de hasta {MAX_FILE_BYTES / 1024 / 1024} MB.</FieldDescription>
        </Field>
        {candidates.length > 0 && (
          <Field>
            <FieldLabel htmlFor="link-existing">O usar uno que ya está en la ficha</FieldLabel>
            <NativeSelect id="link-existing" name="existing" defaultValue="" className="w-full">
              <NativeSelectOption value="">Ninguno</NativeSelectOption>
              {candidates.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
        )}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Volver</Button>}
          <Button type="submit" variant="outline" className="tabular-nums">
            <UploadIcon /> {!pending ? submitLabel : progress !== undefined && progress < 100 ? `Subiendo… ${progress} %` : 'Guardando…'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
