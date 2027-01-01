'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { DOCUMENT_TYPE_LABELS, DOCUMENT_TYPES } from '@medicalos/types';
import { DocumentPaper } from '@/components/document-paper';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { ClinicalDocument, DocumentBody } from '@/lib/documents';
import { useUnsavedWarning } from '@/lib/use-unsaved-warning';
import type { IssueResult } from '../../../../documentos/actions';

export interface BranchOption { id: string; name: string; address: string | null; phone: string | null }

/** Lo que comparten los formularios de todos los tipos. */
export interface IssueProps {
  encounterId:    string;
  branches:       BranchOption[];
  hasAppointment: boolean;
  /** Título, paciente y avisos, arriba del formulario */
  heading:        ReactNode;
  /** Datos del membrete para la vista previa, sin la sucursal, que se elige aquí */
  letterhead:     Omit<ClinicalDocument['letterhead'], 'branch'>;
  now:            string;
  timeZone:       string;
}

interface Props extends IssueProps {
  /** Lo capturado hasta ahora, como se imprimiría */
  body:     DocumentBody;
  /** Se perdería al salir o al cambiar de tipo */
  dirty:    boolean;
  pending:  boolean;
  result:   IssueResult | null;
  branchId: string;
  onBranch: (id: string) => void;
  onSubmit: () => void;
  children: ReactNode;
}

const LEAVE = 'El documento no se ha emitido. ¿Salir y perder lo que escribiste?';

/** Emitir un documento, de borde a borde del panel (clinic-shell.tsx): el formulario a la izquierda y la hoja a la derecha. */
export function IssueLayout({ encounterId, branches, hasAppointment, heading, letterhead, now, timeZone, body, dirty, pending, result, branchId, onBranch, onSubmit, children }: Props) {
  const router = useRouter();
  const form   = useRef<HTMLFormElement>(null);
  useUnsavedWarning(dirty && !pending, LEAVE);
  useEffect(() => { if (result) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(); }, [result]);

  const { type } = body;
  const branch = branches.find(({ id }) => id === branchId) ?? (branches.length === 1 ? branches[0] : null)
    ?? { name: hasAppointment ? 'Sucursal de la cita' : 'Sucursal por elegir', address: null, phone: null };
  const changeType = (next: string) => {
    if (dirty && !window.confirm('Al cambiar de tipo se pierde lo que escribiste. ¿Cambiarlo?')) return;
    router.replace(`/consultas/${encounterId}/documentos/nuevo?tipo=${next}`, { scroll: false });
  };

  return (
    <div className="-mx-4 -mt-5 -mb-8 grid min-w-0 grid-cols-1 overflow-clip rounded-t-2xl text-sm sm:-mx-6 md:-mx-8 md:-my-7 md:rounded-2xl xl:h-[calc(100svh-1.25rem)] xl:min-h-120 xl:grid-cols-2">
      <form ref={form} noValidate className="relative flex min-w-0 flex-col gap-5.5 px-4 py-5 sm:px-6 md:px-8 md:py-7 xl:overflow-y-auto"
        onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
        {heading}
        <Field>
          <FieldLabel htmlFor="document-type">Tipo de documento</FieldLabel>
          <NativeSelect id="document-type" value={type} disabled={pending} onChange={(event) => changeType(event.target.value)} className="w-full">
            {DOCUMENT_TYPES.map((item) => <NativeSelectOption key={item} value={item}>{DOCUMENT_TYPE_LABELS[item]}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        {children}
        {branches.length > 1 && (
          <Field>
            <FieldLabel htmlFor="branchId">Domicilio que se imprime</FieldLabel>
            <NativeSelect id="branchId" value={branchId} disabled={pending} onChange={(event) => onBranch(event.target.value)} className="w-full">
              <NativeSelectOption value="">{hasAppointment ? 'El de la cita' : 'Selecciona…'}</NativeSelectOption>
              {branches.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
        )}
        {result?.error && <Alert variant="destructive"><AlertDescription>{result.error}</AlertDescription></Alert>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto text-xs text-muted-foreground">Al emitirlo ya no se puede cambiar, solo cancelar.</p>
          <Button asChild variant="outline"><Link href={`/consultas/${encounterId}`}>Cancelar</Link></Button>
          <Button type="submit" disabled={pending}>{pending ? 'Emitiendo…' : `Emitir ${DOCUMENT_TYPE_LABELS[type].toLowerCase()}`}</Button>
        </div>
      </form>

      {/* Repite lo del formulario: los lectores de pantalla no la necesitan */}
      <div aria-hidden className="relative min-w-0 border-t px-4 py-7 sm:px-6 xl:overflow-y-auto xl:border-t-0 xl:border-l">
        <p className="font-semibold">Así se imprime</p>
        <p className="mb-3 text-xs text-muted-foreground">Al emitirlo se agregan el folio, el logotipo y la institución del título.</p>
        <div className="rounded-xl bg-background p-4 sm:p-6">
          <div className="mx-auto max-w-[36rem] shadow-panel [zoom:0.8]">
            <DocumentPaper letterhead={{ ...letterhead, branch }} body={body} reference="Folio al emitir" date={now} timeZone={timeZone} />
          </div>
        </div>
      </div>
    </div>
  );
}
