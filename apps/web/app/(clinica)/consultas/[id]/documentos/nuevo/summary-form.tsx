'use client';

import { useState, useTransition } from 'react';
import { SUMMARY_FIELDS } from '@medicalos/types';
import { TextFields } from '@/components/text-fields';
import { Alert, AlertDescription } from '@/components/ui/alert';
import type { SummaryValues } from '@/lib/summary';
import { issueDocument, type IssueResult } from '../../../../documentos/actions';
import { IssueLayout, type IssueProps } from './issue-layout';

interface Props extends IssueProps {
  specialty: string;
  initial:   SummaryValues;
  /** No se tomó todo: hay más consultas o textos de los que caben */
  partial:   boolean;
}

/** Resumen clínico: se parte de lo que ya está en el expediente y el médico lo depura. */
export function SummaryForm({ specialty, initial, partial, ...shared }: Props) {
  const [values, setValues]   = useState(initial);
  const [branchId, setBranch] = useState('');
  const [result, setResult]   = useState<IssueResult | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = SUMMARY_FIELDS.some(({ name }) => values[name] !== initial[name]);

  const submit = () => startTransition(async () => {
    setResult(await issueDocument(shared.encounterId, { type: 'SUMMARY', content: values, ...(branchId && { branchId }) }));
  });

  return (
    <IssueLayout {...shared} body={{ type: 'SUMMARY', content: values }} dirty={dirty} pending={pending} result={result} branchId={branchId} onBranch={setBranch} onSubmit={submit}>
      <p className="text-muted-foreground">
        Se llenó con los antecedentes y las consultas de {specialty}. Quita lo que no haga falta: el paciente se lo puede llevar a otro médico.
        El resumen se solicita por escrito; guarda la solicitud en los archivos del paciente.
      </p>
      {partial && <Alert><AlertDescription>No se incluyó todo el expediente, solo lo más reciente. Agrega lo anterior si es importante.</AlertDescription></Alert>}

      <TextFields fields={SUMMARY_FIELDS} values={values} errors={result?.fieldErrors} disabled={pending}
        onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))} />
    </IssueLayout>
  );
}
