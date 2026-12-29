'use client';

import { CircleCheckBigIcon, ClockIcon, FileTextIcon, PlusIcon, UnlinkIcon } from 'lucide-react';
import { useState, useTransition } from 'react';
import { PATIENT_FILE_CATEGORY_LABELS, STUDY_RESULT_CATEGORIES } from '@medicalos/types';
import { StudiesChip } from '@/components/document-list';
import { LinkFileForm } from '@/components/link-file-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { DocumentSummary } from '@/lib/documents';
import { fileHref } from '@/lib/files';
import { addResult, closeStudies, removeResult, reopenStudies } from '../actions';

interface Props {
  document:   { id: string; encounterId: string; patientId: string; canEdit: boolean };
  status:     NonNullable<DocumentSummary['studies']>;
  /** Los estudios pedidos, en el orden de la hoja */
  studies:    string[];
  results:    { id: string; name: string; detail: string; items: number[] }[];
  /** Por qué ya no se espera lo que falta */
  closure:    { reason: string; detail: string } | null;
  candidates: { id: string; name: string }[];
}

type StudyResultCategory = (typeof STUDY_RESULT_CATEGORIES)[number];

/** Qué resultados de la orden ya llegaron y cuáles faltan. */
export function StudyResultsCard({ document, status, studies, results, closure, candidates }: Props) {
  const [open, setOpen]   = useState<'add' | 'close' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const done = (message: string | null) => { if (!message) setOpen(null); return message; };
  const run = (action: () => Promise<string | null>) => startTransition(async () => setError(await action()));

  const waiting = status.missing > 0 && !closure;
  const itemsOf = (data: FormData) => (studies.length === 1 ? [0] : data.getAll('items').map(Number));

  return (
    <Card className="mb-4 print:hidden">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Resultados</CardTitle>
        <StudiesChip {...status} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <ul className="flex flex-col divide-y">
          {studies.map((study, index) => {
            const files = results.filter(({ items }) => items.includes(index));
            const Icon  = files.length > 0 ? CircleCheckBigIcon : ClockIcon;
            return (
              <li key={index} className="flex items-start gap-2 py-2 first:pt-0 last:pb-0">
                <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                <div className="min-w-0">
                  <p className="font-medium wrap-anywhere">{study}</p>
                  {files.length === 0 && <p className="text-muted-foreground">Sin resultado</p>}
                  {files.map((file) => (
                    <a key={file.id} href={fileHref(document.patientId, file.id)} target="_blank" rel="noreferrer" className="block text-muted-foreground wrap-anywhere hover:text-foreground hover:underline">
                      {file.name} · {file.detail}
                    </a>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>

        {closure && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="min-w-0 wrap-anywhere">
              Ya no se espera lo que falta: {closure.reason} <span className="text-muted-foreground">({closure.detail})</span>
            </p>
            {document.canEdit && <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => run(() => reopenStudies(document.id))}>Volver a esperarlo</Button>}
          </div>
        )}

        {document.canEdit && results.length > 0 && (
          <ul aria-label="Archivos ligados" className="flex flex-col gap-1 border-t pt-4">
            {results.map(({ id, name }) => (
              <li key={id} className="flex items-center gap-2">
                <FileTextIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                <Button type="button" variant="ghost" size="sm" disabled={pending} aria-label={`Desligar ${name} de la orden`} onClick={() => run(() => removeResult(document.id, id))}>
                  <UnlinkIcon /> Desligar
                </Button>
              </li>
            ))}
          </ul>
        )}
        {error && <p role="alert" className="text-destructive">{error}</p>}

        {document.canEdit && open === 'add' && (
          <div className="border-t pt-4">
            <LinkFileForm patientId={document.patientId} encounterId={document.encounterId} submitLabel="Guardar resultado" candidates={candidates}
              onCancel={() => setOpen(null)}
              describe={(data) => {
                const items = itemsOf(data);
                if (items.length === 0) return 'Marca los estudios que trae el archivo';
                return { category: data.get('category') as StudyResultCategory, name: items.map((item) => studies[item]).join(', ') };
              }}
              link={async (fileId, data) => done(await addResult(document.id, { fileId, items: itemsOf(data) }))}>
              {studies.length > 1 && (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 font-medium">Estudios que trae el archivo</legend>
                  {studies.map((study, index) => (
                    <label key={index} className="flex items-start gap-2">
                      <Checkbox name="items" value={String(index)} className="mt-0.5" />
                      <span className="min-w-0 wrap-anywhere">{study}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              <Field>
                <FieldLabel htmlFor="result-category">Tipo</FieldLabel>
                <NativeSelect id="result-category" name="category" className="w-full">
                  {STUDY_RESULT_CATEGORIES.map((category) => <NativeSelectOption key={category} value={category}>{PATIENT_FILE_CATEGORY_LABELS[category]}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
            </LinkFileForm>
          </div>
        )}

        {open === 'close' && <CloseForm onCancel={() => setOpen(null)} action={async (reason) => done(await closeStudies(document.id, reason))} />}
        {document.canEdit && !open && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen('add')}><PlusIcon /> Agregar resultado</Button>
            {waiting && <Button type="button" variant="ghost" size="sm" onClick={() => setOpen('close')}>Ya no se espera lo que falta</Button>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CloseForm({ action, onCancel }: { action: (reason: string) => Promise<string | null>; onCancel: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError]   = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form noValidate className="flex flex-col gap-3 border-t pt-4" onSubmit={(event) => { event.preventDefault(); startTransition(async () => setError(await action(reason))); }}>
      <Field data-invalid={error ? true : undefined}>
        <FieldLabel htmlFor="close-reason">¿Por qué ya no se espera?</FieldLabel>
        <Input id="close-reason" value={reason} maxLength={300} placeholder="El paciente no se hizo el estudio" autoComplete="off" disabled={pending}
          aria-invalid={error ? true : undefined} aria-describedby={error ? 'close-reason-error' : undefined} onChange={(event) => setReason(event.target.value)} />
        {error && <FieldError id="close-reason-error">{error}</FieldError>}
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" disabled={pending} onClick={onCancel}>Volver</Button>
        <Button type="submit" variant="outline" disabled={pending}>{pending ? 'Guardando…' : 'Dejar de esperar'}</Button>
      </div>
    </form>
  );
}
