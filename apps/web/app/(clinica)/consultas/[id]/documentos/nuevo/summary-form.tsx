'use client';

import { useState, useTransition } from 'react';
import { SUMMARY_FIELDS } from '@medicalos/types';
import { TextFields } from '@/components/text-fields';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { SummaryValues } from '@/lib/summary';
import { useUnsavedWarning } from '@/lib/use-unsaved-warning';
import { issueDocument, type IssueResult } from '../../../../documentos/actions';
import { BranchField, type BranchOption } from './branch-field';

interface Props {
  encounterId:    string;
  specialty:      string;
  initial:        SummaryValues;
  /** No se tomó todo: hay más consultas o textos de los que caben */
  partial:        boolean;
  branches:       BranchOption[];
  hasAppointment: boolean;
}

/** Resumen clínico: se parte de lo que ya está en el expediente y el médico lo depura. */
export function SummaryForm({ encounterId, specialty, initial, partial, branches, hasAppointment }: Props) {
  const [values, setValues]   = useState(initial);
  const [branchId, setBranch] = useState('');
  const [result, setResult]   = useState<IssueResult | null>(null);
  const [pending, startTransition] = useTransition();
  useUnsavedWarning(!pending && SUMMARY_FIELDS.some(({ name }) => values[name] !== initial[name]), 'El resumen no se ha emitido. ¿Salir y perder los cambios?');

  const submit = () => startTransition(async () => {
    setResult(await issueDocument(encounterId, { type: 'SUMMARY', content: values, ...(branchId && { branchId }) }));
  });

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <p className="text-sm text-muted-foreground">
        Se llenó con los antecedentes y las consultas de {specialty}. Quita lo que no haga falta: el paciente se lo puede llevar a otro médico.
        El resumen se solicita por escrito; guarda la solicitud en los archivos del paciente.
      </p>
      {partial && <Alert><AlertDescription>No se incluyó todo el expediente, solo lo más reciente. Agrega lo anterior si es importante.</AlertDescription></Alert>}

      <TextFields fields={SUMMARY_FIELDS} values={values} errors={result?.fieldErrors} disabled={pending}
        onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))} />

      <BranchField value={branchId} onChange={setBranch} branches={branches} hasAppointment={hasAppointment} disabled={pending} />

      {result?.error && <Alert variant="destructive"><AlertDescription>{result.error}</AlertDescription></Alert>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className="mr-auto text-sm text-muted-foreground">Al emitirlo ya no se puede cambiar, solo cancelar.</p>
        <Button type="submit" disabled={pending}>{pending ? 'Emitiendo…' : 'Emitir resumen'}</Button>
      </div>
    </form>
  );
}
