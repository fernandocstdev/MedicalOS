'use client';

import { BanIcon, CircleCheckBigIcon, ClockIcon, FileTextIcon, PlusIcon, UnlinkIcon } from 'lucide-react';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { PATIENT_FILE_CATEGORY_LABELS, STUDY_RESULT_CATEGORIES } from '@medicalos/types';
import { StudiesChip } from '@/components/document-list';
import { LinkFileForm } from '@/components/link-file-form';
import { Section } from '@/components/section';
import { StatusChip } from '@/components/status-chip';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { doctorName, formatDateTime } from '@/lib/agenda';
import type { ClinicalDocument, DocumentSummary, StudyItem } from '@/lib/documents';
import { fileHref } from '@/lib/files';
import { addResult, closeStudies, removeResult, reopenStudies } from './actions';

interface Props {
  order:     { id: string; encounterId: string; patientId: string };
  /** Los estudios pedidos, en el orden de la hoja */
  items:     StudyItem[];
  studies:   NonNullable<DocumentSummary['studies']>;
  followUp:  NonNullable<ClinicalDocument['followUp']>;
  timeZone:  string;
  /** Aviso debajo de los estudios */
  children?: ReactNode;
}

type StudyResultCategory = (typeof STUDY_RESULT_CATEGORIES)[number];

const BOX = 'flex flex-col gap-3.5 rounded-xl bg-muted p-4 outline-none';
/** El botón que abrió el formulario desaparece: el foco pasa al formulario */
const focusOnOpen = (node: HTMLElement | null) => node?.focus({ preventScroll: true });

/** Qué resultados de una orden de estudios ya llegaron y cuáles faltan; agregarlos, desligarlos o dejar de esperarlos. */
export function StudyResults({ order, items, studies, followUp, timeZone, children }: Props) {
  const { results, closure, candidates, canEdit } = followUp;
  const [open, setOpen]   = useState<'add' | 'close' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const done = (message: string | null) => { if (!message) setOpen(null); return message; };
  const run  = (action: () => Promise<string | null>) => startTransition(async () => setError(await action()));
  const byline = (iso: string, by: { firstName: string; lastName: string }) => `${formatDateTime(iso, timeZone)} · ${doctorName(by)}`;

  const waiting = studies.missing > 0 && !closure;
  const itemsOf = (data: FormData) => (items.length === 1 ? [0] : data.getAll('items').map(Number));

  return (
    <Section title="Resultados" action={<StudiesChip {...studies} />} className="text-sm">
      <div className="flex flex-col gap-4">
        <ul className="divide-y border-y">
          {items.map(({ name, notes }, index) => {
            const files = results.filter((file) => file.items.includes(index));
            return (
              <li key={index} className="flex min-h-13 flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-2.5">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-medium wrap-anywhere">{name}</p>
                  {notes && <p className="text-xs wrap-anywhere text-muted-foreground">{notes}</p>}
                  {files.map((file) => (
                    <div key={file.id} className="flex items-center gap-1 text-xs text-muted-foreground">
                      <a href={fileHref(order.patientId, file.id)} target="_blank" rel="noreferrer" className="flex min-w-0 items-start gap-1.5 py-1 underline-offset-3 hover:text-foreground hover:underline">
                        <FileTextIcon aria-hidden className="mt-px size-3.5 shrink-0" strokeWidth={1.75} />
                        <span className="min-w-0 wrap-anywhere">{file.name} · {byline(file.createdAt, file.uploadedBy)}</span>
                      </a>
                      {canEdit && (
                        <Button type="button" variant="ghost" size="icon-sm" disabled={pending} title="Desligar de la orden" aria-label={`Desligar ${file.name} de la orden`} onClick={() => run(() => removeResult(order.id, file.id))}>
                          <UnlinkIcon strokeWidth={1.75} />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                {files.length > 0 ? <StatusChip icon={CircleCheckBigIcon} tone="success">Con resultado</StatusChip>
                  : closure ? <StatusChip icon={BanIcon} tone="neutral">Ya no se espera</StatusChip>
                  : <StatusChip icon={ClockIcon} tone="warning">Falta</StatusChip>}
              </li>
            );
          })}
        </ul>

        {closure && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-xl bg-muted px-4 py-3">
            <div className="min-w-0 flex-1 basis-60">
              <p className="wrap-anywhere"><span className="sr-only">Ya no se espera lo que falta: </span>{closure.reason}</p>
              <p className="text-xs text-muted-foreground tabular-nums">{byline(closure.closedAt, closure.closedBy)}</p>
            </div>
            {canEdit && <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => reopenStudies(order.id))}>Volver a esperarlo</Button>}
          </div>
        )}
        {children}
        {error && <p role="alert" className="text-destructive">{error}</p>}

        {canEdit && open === 'add' && (
          <section ref={focusOnOpen} tabIndex={-1} aria-labelledby="add-result" className={BOX}>
            <h3 id="add-result" className="font-semibold">Agregar resultado</h3>
            <LinkFileForm patientId={order.patientId} encounterId={order.encounterId} submitLabel="Guardar resultado" candidates={candidates}
              onCancel={() => setOpen(null)}
              describe={(data) => {
                const chosen = itemsOf(data);
                if (chosen.length === 0) return 'Marca los estudios que trae el archivo';
                return { category: data.get('category') as StudyResultCategory, name: chosen.map((item) => items[item].name).join(', ') };
              }}
              link={async (fileId, data) => done(await addResult(order.id, { fileId, items: itemsOf(data) }))}>
              {items.length > 1 && (
                <fieldset className="sm:col-span-2">
                  <legend className="mb-1 text-xs text-muted-foreground">Estudios que trae el archivo</legend>
                  {items.map(({ name }, index) => (
                    <label key={index} className="flex items-start gap-2.5 py-1.5">
                      <Checkbox name="items" value={String(index)} className="mt-0.5" />
                      <span className="min-w-0 wrap-anywhere">{name}</span>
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
          </section>
        )}
        {canEdit && open === 'close' && <CloseForm onCancel={() => setOpen(null)} action={async (reason) => done(await closeStudies(order.id, reason))} />}

        {canEdit && !open && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setOpen('add')}><PlusIcon />Agregar resultado</Button>
            {waiting && <Button type="button" variant="outline" onClick={() => setOpen('close')}>Ya no se espera lo que falta</Button>}
          </div>
        )}
      </div>
    </Section>
  );
}

function CloseForm({ action, onCancel }: { action: (reason: string) => Promise<string | null>; onCancel: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError]   = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  // Al abrirse, y de nuevo si no se pudo guardar: mientras guarda, el campo está desactivado y pierde el foco
  useEffect(() => { if (!pending) input.current?.focus({ preventScroll: true }); }, [pending]);
  return (
    <form noValidate className={BOX} onSubmit={(event) => { event.preventDefault(); startTransition(async () => setError(await action(reason))); }}>
      <h3 className="font-semibold">Dejar de esperar lo que falta</h3>
      <Field data-invalid={error ? true : undefined}>
        <FieldLabel htmlFor="close-reason">¿Por qué ya no se espera?</FieldLabel>
        <Input ref={input} id="close-reason" value={reason} maxLength={300} placeholder="El paciente no se hizo el estudio" autoComplete="off" disabled={pending}
          aria-invalid={error ? true : undefined} aria-describedby={error ? 'close-reason-error' : 'close-reason-hint'} onChange={(event) => setReason(event.target.value)} />
        {error ? <FieldError id="close-reason-error">{error}</FieldError> : <FieldDescription id="close-reason-hint">La orden sigue siendo válida.</FieldDescription>}
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Dejar de esperar'}</Button>
      </div>
    </form>
  );
}
