'use client';

import { DownloadIcon, FileTextIcon, ImageIcon, UploadIcon, XIcon } from 'lucide-react';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { FILE_CONTENT_TYPES, MAX_FILE_BYTES, MAX_FILE_NAME, PATIENT_FILE_CATEGORIES, PATIENT_FILE_CATEGORY_LABELS } from '@medicalos/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { formatDateTime } from '@/lib/agenda';
import { fileHref, formatBytes, putFile, UPLOAD_FAILED, type PatientFile } from '@/lib/files';
import { addFile, removeFile, requestUpload } from './file-actions';

interface Props {
  patientId:    string;
  files:        PatientFile[];
  timeZone:     string;
  /** Ve los archivos clínicos */
  seesClinical: boolean;
}

/** Archivos adjuntos: se abren en otra pestaña con un enlace temporal. */
export function FilesCard({ patientId, files, timeZone, seesClinical }: Props) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const remove = (id: string) => startTransition(async () => setError((await removeFile(patientId, id)).error));

  return (
    <Card className="mt-4">
      <CardHeader><CardTitle>Archivos adjuntos</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        {files.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {seesClinical ? 'Sin archivos. Agrega estudios, consentimientos firmados o identificaciones.' : 'Sin archivos administrativos.'}
          </p>
        ) : (
          <ul className="flex flex-col divide-y">
            {files.map((file) => {
              const Icon = file.contentType.startsWith('image/') ? ImageIcon : FileTextIcon;
              return (
                <li key={file.id} className="flex items-center gap-2 py-2 text-sm">
                  <a href={fileHref(patientId, file.id)} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-start gap-2 rounded-md hover:underline">
                    <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    <span className="min-w-0">
                      <span className="block font-medium wrap-anywhere">{file.name}</span>
                      <span className="block text-muted-foreground tabular-nums">
                        {PATIENT_FILE_CATEGORY_LABELS[file.category]} · {formatDateTime(file.createdAt, timeZone)} · {file.uploadedBy.firstName} {file.uploadedBy.lastName} · {formatBytes(file.sizeBytes)}
                      </span>
                    </span>
                  </a>
                  <Button asChild variant="ghost" size="icon-sm">
                    <a href={fileHref(patientId, file.id, true)} aria-label={`Descargar ${file.name}`}><DownloadIcon /></a>
                  </Button>
                  {file.canRemove && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button type="button" variant="ghost" size="icon-sm" disabled={pending} aria-label={`Quitar ${file.name}`}><XIcon /></Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>¿Quitar “{file.name}”?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Dejará de verse en la ficha. La clínica lo conserva como parte del expediente y queda en el historial de cambios.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction variant="destructive" onClick={() => remove(file.id)}>Quitar</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <UploadForm patientId={patientId} />
      </CardContent>
    </Card>
  );
}

/** Nombre del archivo sin extensión, para proponerlo al elegirlo. */
const baseName = (name: string) => name.replace(/\.[^.]{1,5}$/, '').slice(0, MAX_FILE_NAME);

function UploadForm({ patientId }: { patientId: string }) {
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [progress, setProgress] = useState<number>();
  const uploading = progress !== undefined;

  async function upload(file: File, category: string): Promise<{ error?: string; visible?: boolean }> {
    const target = await requestUpload(patientId, { contentType: file.type, size: file.size });
    if (target.error !== undefined) return target;
    if (!(await putFile(target.url, file, file.type, setProgress))) return { error: UPLOAD_FAILED };
    return addFile(patientId, { uploadId: target.uploadId, category, name });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get('file');
    const category = String(data.get('category') ?? '');
    setDone(undefined);
    setError(undefined);
    if (!(file instanceof File) || file.size === 0) return setError('Elige un archivo');
    if (!category) return setError('Selecciona el tipo de archivo');
    if (!name.trim()) return setError('Escribe el nombre');
    setProgress(0);
    try {
      const result = await upload(file, category);
      if (result.error) return setError(result.error);
      setDone(result.visible
        ? 'Archivo agregado.'
        : 'Archivo guardado. No aparece en tu lista porque es clínico: solo lo ven Administrador, Médico y Enfermería.');
      form.current?.reset();
      setName('');
    } catch {
      setError(UPLOAD_FAILED);
    } finally {
      setProgress(undefined);
    }
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-3 border-t pt-4">
      <div className="grid items-start gap-3 sm:grid-cols-2">
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="file">Agregar archivo</FieldLabel>
          <Input id="file" name="file" type="file" accept={FILE_CONTENT_TYPES.join(',')} disabled={uploading} aria-describedby="file-hint"
            onChange={(event) => { const file = event.target.files?.[0]; if (file) setName(baseName(file.name)); setDone(undefined); setError(undefined); }} />
          <FieldDescription id="file-hint">PDF, JPG, PNG o WebP de hasta {MAX_FILE_BYTES / 1024 / 1024} MB. Los estudios, documentos clínicos y consentimientos solo los ven Administrador, Médico y Enfermería.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="file-category">Tipo</FieldLabel>
          <NativeSelect id="file-category" name="category" defaultValue="" disabled={uploading} className="w-full">
            <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
            {PATIENT_FILE_CATEGORIES.map((category) => (
              <NativeSelectOption key={category} value={category}>{PATIENT_FILE_CATEGORY_LABELS[category]}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="file-name">Nombre</FieldLabel>
          <Input id="file-name" value={name} maxLength={MAX_FILE_NAME} disabled={uploading} autoComplete="off" onChange={(event) => setName(event.target.value)} />
        </Field>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">{done}</p>
      <Button type="submit" variant="outline" className="self-end tabular-nums" disabled={uploading}>
        <UploadIcon /> {!uploading ? 'Subir archivo' : progress < 100 ? `Subiendo… ${progress} %` : 'Guardando…'}
      </Button>
    </form>
  );
}
