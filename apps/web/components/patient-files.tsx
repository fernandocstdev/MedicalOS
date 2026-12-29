'use client';

import { DownloadIcon, FileTextIcon, ImageIcon, UnlinkIcon, UploadIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import {
  ALL_TEETH, FILE_CONTENT_TYPES, MAX_FILE_BYTES, MAX_FILE_NAME, PATIENT_FILE_CATEGORY_LABELS, toothName, type PatientFileCategoryName,
} from '@medicalos/types';
import { addFile, placeFile, removeFile, requestUpload } from '@/app/(clinica)/pacientes/[id]/file-actions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { formatDateTime } from '@/lib/agenda';
import { fileHref, formatBytes, putFile, UPLOAD_FAILED, type PatientFile } from '@/lib/files';

interface ListProps {
  patientId: string;
  files:     PatientFile[];
  timeZone:  string;
  empty:     string;
  /** En la consulta: permite sacarlos de ella. En la ficha se omite y cada archivo dice de qué consulta es. */
  encounter?: { id: string; confidential: boolean };
}

/** Archivos adjuntos: se abren en otra pestaña con un enlace temporal. */
export function FileList({ patientId, files, timeZone, empty, encounter }: ListProps) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<{ error?: string }>) => startTransition(async () => setError((await action()).error));

  return (
    <>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {files.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : (
        <ul className="flex flex-col divide-y">
          {files.map((file) => {
            const Icon = file.contentType.startsWith('image/') ? ImageIcon : FileTextIcon;
            return (
              <li key={file.id} className="flex items-center gap-2 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <a href={fileHref(patientId, file.id)} target="_blank" rel="noreferrer" className="flex min-w-0 items-start gap-2 rounded-md hover:underline">
                    <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    <span className="min-w-0">
                      <span className="block font-medium wrap-anywhere">{file.name}</span>
                      <span className="block text-muted-foreground tabular-nums">
                        {PATIENT_FILE_CATEGORY_LABELS[file.category]}{file.tooth !== null && ` · Pieza ${file.tooth}`} · {formatDateTime(file.createdAt, timeZone)} · {file.uploadedBy.firstName} {file.uploadedBy.lastName} · {formatBytes(file.sizeBytes)}
                      </span>
                    </span>
                  </a>
                  {!encounter && file.encounter && (
                    <Link href={`/consultas/${file.encounter.id}`} className="ml-6 text-muted-foreground hover:text-foreground hover:underline">
                      Consulta de {file.encounter.specialty}, {formatDateTime(file.encounter.date, timeZone)}
                    </Link>
                  )}
                </div>
                <Button asChild variant="ghost" size="icon-sm">
                  <a href={fileHref(patientId, file.id, true)} aria-label={`Descargar ${file.name}`}><DownloadIcon /></a>
                </Button>
                {encounter && !file.documentId && (
                  <Confirm label={`Sacar ${file.name} de la consulta`} icon={<UnlinkIcon />} disabled={pending} title={`¿Sacar “${file.name}” de la consulta?`} action="Sacar"
                    description={encounter.confidential
                      ? 'Se queda en la ficha del paciente y dejará de ser confidencial: lo verán todos los médicos, Enfermería y el administrador.'
                      : 'Se queda en la ficha del paciente, sin consulta.'}
                    onConfirm={() => run(() => placeFile(patientId, file.id, { encounterId: null }, encounter.id))} />
                )}
                {file.canRemove && (
                  <Confirm label={`Quitar ${file.name}`} icon={<XIcon />} disabled={pending} title={`¿Quitar “${file.name}”?`} action="Quitar" destructive
                    description={`Dejará de verse en la ficha${file.encounter ? ' y en su consulta' : ''}.${!file.documentId ? '' : file.category === 'CONSENT' ? ' El consentimiento volverá a quedar pendiente de firma.' : ' Sus estudios volverán a quedar pendientes en la orden.'} La clínica lo conserva como parte del expediente y queda en el historial de cambios.`}
                    onConfirm={() => run(() => removeFile(patientId, file.id, file.encounter?.id))} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function Confirm({ label, icon, disabled, title, description, action, destructive, onConfirm }: {
  label: string; icon: ReactNode; disabled: boolean; title: string; description: string; action: string; destructive?: boolean; onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label={label} title={label}>{icon}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction variant={destructive ? 'destructive' : 'default'} onClick={onConfirm}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const TEETH = [...ALL_TEETH].sort((a, b) => a - b);

/** Pieza dental a la que corresponde el archivo; vacía, ninguna en particular. */
export function ToothField({ id, disabled }: { id: string; disabled: boolean }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>Pieza <span className="font-normal text-muted-foreground">(opcional)</span></FieldLabel>
      <NativeSelect id={id} name="tooth" defaultValue="" disabled={disabled} className="w-full">
        <NativeSelectOption value="">Ninguna en particular</NativeSelectOption>
        {TEETH.map((tooth) => <NativeSelectOption key={tooth} value={String(tooth)}>{tooth} · {toothName(tooth)}</NativeSelectOption>)}
      </NativeSelect>
    </Field>
  );
}

export const toothFrom = (data: FormData) => (data.get('tooth') ? Number(data.get('tooth')) : undefined);

/** Nombre del archivo sin extensión, para proponerlo al elegirlo. */
const baseName = (name: string) => name.replace(/\.[^.]{1,5}$/, '').slice(0, MAX_FILE_NAME);

interface UploadProps {
  patientId:    string;
  categories:   readonly PatientFileCategoryName[];
  /** Quién podrá verlo */
  hint:         string;
  /** Consulta a la que se agrega */
  encounterId?: string;
  /** Pregunta la pieza: solo en consultas dentales */
  dental?:      boolean;
}

export function UploadForm({ patientId, categories, hint, encounterId, dental = false }: UploadProps) {
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [progress, setProgress] = useState<number>();
  const uploading = progress !== undefined;

  async function upload(file: File, category: string, tooth?: number): Promise<{ error?: string; visible?: boolean }> {
    const target = await requestUpload(patientId, { contentType: file.type, size: file.size });
    if (target.error !== undefined) return target;
    if (!(await putFile(target.url, file, file.type, setProgress))) return { error: UPLOAD_FAILED };
    return addFile(patientId, { uploadId: target.uploadId, category, name, encounterId, tooth });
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
      const result = await upload(file, category, toothFrom(data));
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
          <FieldDescription id="file-hint">PDF, JPG, PNG o WebP de hasta {MAX_FILE_BYTES / 1024 / 1024} MB. {hint}</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="file-category">Tipo</FieldLabel>
          <NativeSelect id="file-category" name="category" defaultValue="" disabled={uploading} className="w-full">
            <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
            {categories.map((category) => (
              <NativeSelectOption key={category} value={category}>{PATIENT_FILE_CATEGORY_LABELS[category]}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        {dental && <ToothField id="file-tooth" disabled={uploading} />}
        <Field className={dental ? 'sm:col-span-2' : undefined}>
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
