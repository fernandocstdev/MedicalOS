'use client';

import { FileCheckIcon, UploadIcon } from 'lucide-react';
import { useState, useTransition, type FormEvent } from 'react';
import { FILE_CONTENT_TYPES, MAX_FILE_BYTES, MAX_FILE_NAME } from '@medicalos/types';
import { SignatureChip } from '@/components/document-list';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { fileHref, putFile, UPLOAD_FAILED } from '@/lib/files';
import { addFile, requestUpload } from '../../pacientes/[id]/file-actions';
import { setSignedFile } from '../actions';

interface Props {
  document:   { id: string; encounterId: string; patientId: string; canEdit: boolean };
  /** Nombre con que se guarda el archivo que se suba */
  fileName:   string;
  signed:     { id: string; name: string; detail: string } | null;
  /** Consentimientos firmados que ya están en la ficha o en la consulta, sin ligar */
  candidates: { id: string; name: string }[];
}

/** Versión firmada en papel de un consentimiento: subirla o usar una que ya se escaneó. */
export function SignedFileCard({ document, fileName, signed, candidates }: Props) {
  const [changing, setChanging] = useState(false);
  const [error, setError]       = useState<string | null>(null);
  const [progress, setProgress] = useState<number>();
  const [pending, startTransition] = useTransition();
  const showForm = document.canEdit && (!signed || changing);

  const link = async (fileId: string) => {
    const message = await setSignedFile(document.id, fileId);
    setError(message);
    if (!message) setChanging(false);
  };

  async function upload(file: File): Promise<string | null> {
    const target = await requestUpload(document.patientId, { contentType: file.type, size: file.size });
    if (target.error !== undefined) return target.error;
    if (!(await putFile(target.url, file, file.type, setProgress))) return UPLOAD_FAILED;
    const added = await addFile(document.patientId, {
      uploadId: target.uploadId, category: 'CONSENT', name: fileName.slice(0, MAX_FILE_NAME), encounterId: document.encounterId,
    });
    if (added.error !== undefined) return added.error;
    await link(added.id);
    return null;
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get('file');
    const existing = String(data.get('existing') ?? '');
    setError(null);
    const chosen = file instanceof File && file.size > 0 ? file : null;
    if (chosen && existing) return setError('Sube un archivo o elige uno de la ficha, no los dos');
    if (existing) return startTransition(() => link(existing));
    if (!chosen) return setError('Elige un archivo');
    startTransition(async () => {
      setProgress(0);
      try {
        const message = await upload(chosen);
        if (message) setError(message);
      } catch {
        setError(UPLOAD_FAILED);
      } finally {
        setProgress(undefined);
      }
    });
  };

  return (
    <Card className="mb-4 print:hidden">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Documento firmado</CardTitle>
        <SignatureChip status={signed ? 'SIGNED' : 'PENDING'} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {signed ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <a href={fileHref(document.patientId, signed.id)} target="_blank" rel="noreferrer" className="flex min-w-0 items-start gap-2 hover:underline">
              <FileCheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              <span className="min-w-0">
                <span className="block font-medium wrap-anywhere">{signed.name}</span>
                <span className="block text-muted-foreground">{signed.detail}</span>
              </span>
            </a>
            {document.canEdit && !changing && <Button type="button" variant="outline" size="sm" onClick={() => setChanging(true)}>Cambiar archivo</Button>}
          </div>
        ) : <p className="text-muted-foreground">Imprímelo, recaba las firmas y sube aquí el documento escaneado o una foto legible.</p>}

        {showForm && (
          <form onSubmit={submit} noValidate className="flex flex-col gap-3">
            <Field>
              <FieldLabel htmlFor="signed-file">Subir archivo</FieldLabel>
              <Input id="signed-file" name="file" type="file" accept={FILE_CONTENT_TYPES.join(',')} disabled={pending} aria-describedby="signed-file-hint" onChange={() => setError(null)} />
              <FieldDescription id="signed-file-hint">PDF, JPG, PNG o WebP de hasta {MAX_FILE_BYTES / 1024 / 1024} MB.</FieldDescription>
            </Field>
            {candidates.length > 0 && (
              <Field>
                <FieldLabel htmlFor="signed-existing">O usar uno que ya está en la ficha</FieldLabel>
                <NativeSelect id="signed-existing" name="existing" defaultValue="" disabled={pending} className="w-full">
                  <NativeSelectOption value="">Ninguno</NativeSelectOption>
                  {candidates.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
            )}
            {error && <p role="alert" className="text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              {changing && <Button type="button" variant="ghost" disabled={pending} onClick={() => { setChanging(false); setError(null); }}>Volver</Button>}
              <Button type="submit" variant="outline" className="tabular-nums" disabled={pending}>
                <UploadIcon /> {!pending ? 'Guardar documento firmado' : progress !== undefined && progress < 100 ? `Subiendo… ${progress} %` : 'Guardando…'}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
