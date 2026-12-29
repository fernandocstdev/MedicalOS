'use client';

import { useState, useTransition } from 'react';
import { DEFAULT_CONSENT_AUTHORIZATION } from '@medicalos/types';
import { ConsentFields, type ConsentValues } from '@/components/consent-fields';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { ConsentTemplate } from '@/lib/documents';
import { issueDocument, type IssueResult } from '../../../../documentos/actions';
import { IssueLayout, type IssueProps } from './issue-layout';

const EMPTY: ConsentValues = { title: '', procedure: '', risks: '', benefits: '', alternatives: '', authorization: DEFAULT_CONSENT_AUTHORIZATION };

interface Props extends IssueProps {
  templates: ConsentTemplate[];
  /** Menor de edad: de entrada firma otra persona */
  minor:     boolean;
}

/** Consentimiento informado: se parte de un texto de la clínica y se ajusta para el paciente. */
export function ConsentIssueForm({ templates, minor, ...shared }: Props) {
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

  const dirty = (Object.keys(EMPTY) as (keyof ConsentValues)[]).some((name) => values[name] !== EMPTY[name]) || person.name !== '' || person.relationship !== '';
  const submit = () => startTransition(async () => {
    setResult(await issueDocument(shared.encounterId, { type: 'CONSENT', content: { ...values, representative: other ? person : null }, ...(branchId && { branchId }) }));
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
    <IssueLayout {...shared} body={{ type: 'CONSENT', content: { ...values, title: values.title || 'Título', representative: other ? { name: person.name || 'Quien firma', relationship: person.relationship || 'Representante' } : null } }}
      dirty={dirty} pending={pending} result={result} branchId={branchId} onBranch={setBranch} onSubmit={submit}>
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
    </IssueLayout>
  );
}
