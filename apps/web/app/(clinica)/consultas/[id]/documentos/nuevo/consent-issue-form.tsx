'use client';

import { useState, useTransition } from 'react';
import { DEFAULT_CONSENT_AUTHORIZATION } from '@medicalos/types';
import { ConsentFields, type ConsentValues } from '@/components/consent-fields';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { ConsentTemplate } from '@/lib/documents';
import { issueDocument, type IssueResult } from '../../../../documentos/actions';
import { BranchField, type BranchOption } from './branch-field';

const EMPTY: ConsentValues = { title: '', procedure: '', risks: '', benefits: '', alternatives: '', authorization: DEFAULT_CONSENT_AUTHORIZATION };

interface Props {
  encounterId:    string;
  templates:      ConsentTemplate[];
  /** Menor de edad: de entrada firma otra persona */
  minor:          boolean;
  branches:       BranchOption[];
  hasAppointment: boolean;
}

/** Consentimiento informado: se parte de un texto de la clínica y se ajusta para el paciente. */
export function ConsentIssueForm({ encounterId, templates, minor, branches, hasAppointment }: Props) {
  const [templateId, setTemplate] = useState('');
  const [values, setValues]       = useState(EMPTY);
  const [other, setOther]         = useState(minor);
  const [person, setPerson]       = useState({ name: '', relationship: '' });
  const [branchId, setBranch]     = useState('');
  const [result, setResult]       = useState<IssueResult | null>(null);
  const [pending, startTransition] = useTransition();
  const errorOf = (name: string) => result?.fieldErrors?.[name];

  const choose = (id: string) => {
    const template = templates.find((item) => item.id === id);
    setTemplate(id);
    setResult(null);
    setValues(template ? {
      title: template.title, procedure: template.procedure, risks: template.risks, benefits: template.benefits,
      alternatives: template.alternatives ?? '', authorization: template.authorization,
    } : EMPTY);
  };

  const submit = () => startTransition(async () => {
    setResult(await issueDocument(encounterId, { type: 'CONSENT', content: { ...values, representative: other ? person : null }, ...(branchId && { branchId }) }));
  });

  const personField = (name: 'name' | 'relationship', label: string, max: number, placeholder: string) => {
    const id = `representative.${name}`;
    return (
      <Field data-invalid={errorOf(id) ? true : undefined}>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Input id={id} value={person[name]} maxLength={max} placeholder={placeholder} disabled={pending} autoComplete="off"
          aria-invalid={errorOf(id) ? true : undefined} aria-describedby={errorOf(id) ? `${id}-error` : undefined}
          onChange={(event) => setPerson({ ...person, [name]: event.target.value })} />
        {errorOf(id) && <FieldError id={`${id}-error`}>{errorOf(id)}</FieldError>}
      </Field>
    );
  };

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
      {templates.length > 0 ? (
        <Field>
          <FieldLabel htmlFor="template">Texto de la clínica</FieldLabel>
          <NativeSelect id="template" value={templateId} disabled={pending} onChange={(event) => choose(event.target.value)} className="w-full">
            <NativeSelectOption value="">Escribirlo desde cero</NativeSelectOption>
            {templates.map(({ id, title }) => <NativeSelectOption key={id} value={id}>{title}</NativeSelectOption>)}
          </NativeSelect>
          <FieldDescription>Al elegir otro se reemplaza lo escrito abajo.</FieldDescription>
        </Field>
      ) : (
        <p className="text-sm text-muted-foreground">La clínica aún no tiene textos guardados. Un administrador los crea en Configuración → Consentimientos.</p>
      )}

      <ConsentFields values={values} onChange={setValues} errors={result?.fieldErrors} disabled={pending} />

      <Field>
        <FieldLabel htmlFor="signer">Quién firma</FieldLabel>
        <NativeSelect id="signer" value={other ? 'other' : 'patient'} disabled={pending} onChange={(event) => setOther(event.target.value === 'other')} className="w-full">
          <NativeSelectOption value="patient">El paciente</NativeSelectOption>
          <NativeSelectOption value="other">Otra persona en su nombre</NativeSelectOption>
        </NativeSelect>
        {minor && <FieldDescription>El paciente es menor de edad: firma su madre, padre o tutor.</FieldDescription>}
      </Field>
      {other && (
        <div className="grid items-start gap-4 sm:grid-cols-2">
          {personField('name', 'Nombre completo', 200, 'Eva Paz Ruiz')}
          {personField('relationship', 'Parentesco o representación', 60, 'Madre')}
        </div>
      )}

      <BranchField value={branchId} onChange={setBranch} branches={branches} hasAppointment={hasAppointment} disabled={pending} />

      {result?.error && <Alert variant="destructive"><AlertDescription>{result.error}</AlertDescription></Alert>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className="mr-auto text-sm text-muted-foreground">Al emitirlo ya no se puede cambiar, solo cancelar.</p>
        <Button type="submit" disabled={pending}>{pending ? 'Emitiendo…' : 'Emitir consentimiento'}</Button>
      </div>
    </form>
  );
}
