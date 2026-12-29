'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { CLINICAL_FILE_CATEGORIES } from '@medicalos/types';
import { FileList, ToothField, toothFrom, UploadForm } from '@/components/patient-files';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { PatientFile } from '@/lib/files';
import { placeFile } from '../../pacientes/[id]/file-actions';

interface Props {
  patientId: string;
  encounter: { id: string; specialty: { name: string; confidential: boolean } };
  files:     PatientFile[];
  /** Clínicos de la ficha que aún no son de ninguna consulta */
  unplaced:  PatientFile[];
  dental:    boolean;
  timeZone:  string;
}

/** Fotografías, radiografías y estudios de la consulta. También después de firmarla: los resultados suelen llegar luego. */
export function EncounterFilesCard({ patientId, encounter, files, unplaced, dental, timeZone }: Props) {
  const { id, specialty: { name, confidential } } = encounter;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Archivos</CardTitle>
        {confidential && <CardDescription>Confidenciales: solo los ven los profesionales de {name}.</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FileList patientId={patientId} files={files} timeZone={timeZone} encounter={{ id, confidential }} empty="Sin archivos en esta consulta." />
        {unplaced.length > 0 && <PlaceForm patientId={patientId} encounterId={id} files={unplaced} dental={dental} confidential={confidential} specialty={name} />}
        <UploadForm patientId={patientId} encounterId={id} categories={CLINICAL_FILE_CATEGORIES} dental={dental}
          hint={confidential ? `Solo lo verán los profesionales de ${name}.` : 'Lo verán Administrador, Médico y Enfermería.'} />
      </CardContent>
    </Card>
  );
}

/** Trae a la consulta un archivo que ya estaba en la ficha, p. ej. lo que escaneó recepción. */
function PlaceForm({ patientId, encounterId, files, dental, confidential, specialty }: {
  patientId: string; encounterId: string; files: PatientFile[]; dental: boolean; confidential: boolean; specialty: string;
}) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form   = event.currentTarget;
    const data   = new FormData(form);
    const fileId = String(data.get('fileId') ?? '');
    if (!fileId) return setError('Elige un archivo');
    startTransition(async () => {
      const { error: failed } = await placeFile(patientId, fileId, { encounterId, tooth: toothFrom(data) ?? null }, encounterId);
      setError(failed);
      if (!failed) form.reset();
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t pt-4">
      <div className="grid items-start gap-3 sm:grid-cols-2">
        <Field className={dental ? undefined : 'sm:col-span-2'}>
          <FieldLabel htmlFor="place-file">Usar un archivo de la ficha</FieldLabel>
          <NativeSelect id="place-file" name="fileId" defaultValue="" disabled={pending} className="w-full">
            <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
            {files.map((file) => <NativeSelectOption key={file.id} value={file.id}>{file.name}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        {dental && <ToothField id="place-tooth" disabled={pending} />}
      </div>
      {confidential && <p className="text-sm text-muted-foreground">Dejarán de verlo quienes no son profesionales de {specialty}.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" variant="outline" className="self-end" disabled={pending}>{pending ? 'Agregando…' : 'Agregar a la consulta'}</Button>
    </form>
  );
}
