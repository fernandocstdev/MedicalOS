'use client';

import { PlusIcon, XIcon } from 'lucide-react';
import { useState, useTransition } from 'react';
import type { DocumentTypeName } from '@medicalos/types';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { DocumentBody } from '@/lib/documents';
import { issueDocument, type IssueResult } from '../../../../documentos/actions';
import { IssueLayout, type IssueProps } from './issue-layout';

type Row = Record<string, string>;
interface Column { name: string; label: string; max: number; placeholder?: string; optional?: boolean; list?: string[] }

const COLUMNS: Record<'PRESCRIPTION' | 'STUDY_ORDER', Column[]> = {
  PRESCRIPTION: [
    { name: 'name', label: 'Medicamento (nombre genérico)', max: 200, placeholder: 'Paracetamol' },
    { name: 'presentation', label: 'Presentación', max: 150, placeholder: 'Tabletas 500 mg', optional: true },
    { name: 'dose', label: 'Dosis', max: 100, placeholder: '1 tableta' },
    { name: 'route', label: 'Vía', max: 50, list: ['Oral', 'Sublingual', 'Tópica', 'Intramuscular', 'Intravenosa', 'Subcutánea', 'Inhalada', 'Nasal', 'Oftálmica', 'Ótica', 'Rectal', 'Vaginal'] },
    { name: 'frequency', label: 'Frecuencia', max: 100, placeholder: 'Cada 8 horas' },
    { name: 'duration', label: 'Duración', max: 100, placeholder: '3 días' },
  ],
  STUDY_ORDER: [
    { name: 'name', label: 'Estudio', max: 200, placeholder: 'Biometría hemática' },
    { name: 'notes', label: 'Indicaciones', max: 300, placeholder: 'Ayuno de 8 horas', optional: true },
  ],
};

interface Props extends IssueProps {
  type:    Exclude<DocumentTypeName, 'CONSENT' | 'SUMMARY'>;
  initial: string;
  today:   string;
}

const optional = <span className="font-normal text-muted-foreground"> (opcional)</span>;

export function DocumentForm({ type, initial, today, ...shared }: Props) {
  const columns = type === 'PRESCRIPTION' || type === 'STUDY_ORDER' ? COLUMNS[type] : null;
  const emptyRow = (): Row => Object.fromEntries((columns ?? []).map(({ name }) => [name, name === 'route' ? 'Oral' : '']));
  const [rows, setRows]     = useState<Row[]>(() => (columns ? [emptyRow()] : []));
  const [text, setText]     = useState(initial);
  const [start, setStart]   = useState(today);
  const [days, setDays]     = useState('1');
  const [branchId, setBranch] = useState('');
  const [result, setResult] = useState<IssueResult | null>(null);
  const [pending, startTransition] = useTransition();

  const errorOf = (name: string) => result?.fieldErrors?.[name];
  const invalid = (name: string) => ({
    'aria-invalid': errorOf(name) ? true : undefined,
    'aria-describedby': errorOf(name) ? `${name}-error` : undefined,
  });
  const showError = (name: string) => errorOf(name) && <FieldError id={`${name}-error`}>{errorOf(name)}</FieldError>;
  const textName = columns ? 'notes' : 'body';

  const typed = (row: Row) => Object.entries(row).some(([name, value]) => name !== 'route' && value.trim());
  const dirty = rows.some(typed) || text !== initial || start !== today || days !== '1';
  // En la hoja solo sale lo que ya se escribió
  const preview = {
    type,
    content: columns ? { items: rows.filter(typed), notes: text }
      : type === 'REST_NOTE' ? { startDate: start || today, days: Math.min(Math.max(Math.trunc(Number(days)) || 1, 1), 180), body: text } : { body: text },
  } as DocumentBody;

  const submit = () => startTransition(async () => {
    const content = columns ? { items: rows, notes: text }
      : type === 'REST_NOTE' ? { startDate: start, days: Number(days), body: text } : { body: text };
    // La acción valida con Zod que el contenido sea el de su tipo
    setResult(await issueDocument(shared.encounterId, { type, content, ...(branchId && { branchId }) } as DocumentBody));
  });

  return (
    <IssueLayout {...shared} body={preview} dirty={dirty} pending={pending} result={result} branchId={branchId} onBranch={setBranch} onSubmit={submit}>
      {columns && rows.map((row, index) => (
        <fieldset key={index} disabled={pending} className="min-w-0">
          <legend className="mb-3 font-semibold">{type === 'PRESCRIPTION' ? 'Medicamento' : 'Estudio'} {index + 1}</legend>
          <div className="grid items-start gap-3.5 sm:grid-cols-2">
            {columns.map(({ name, label, max, placeholder, optional: isOptional, list }) => {
              const id = `items.${index}.${name}`;
              return (
                <Field key={name} data-invalid={errorOf(id) ? true : undefined}>
                  <FieldLabel htmlFor={id}><span>{label}{isOptional && optional}</span></FieldLabel>
                  <Input id={id} value={row[name]} maxLength={max} placeholder={placeholder} list={list && `${id}-list`} {...invalid(id)}
                    onChange={(event) => setRows(rows.map((item, i) => (i === index ? { ...item, [name]: event.target.value } : item)))} />
                  {list && <datalist id={`${id}-list`}>{list.map((value) => <option key={value} value={value} />)}</datalist>}
                  {showError(id)}
                </Field>
              );
            })}
          </div>
          {rows.length > 1 && (
            <Button type="button" variant="ghost" size="sm" className="mt-3 -ml-2"
              onClick={() => { setResult(null); setRows(rows.filter((_, i) => i !== index)); }}>
              <XIcon /> Quitar
            </Button>
          )}
        </fieldset>
      ))}
      {columns && (
        <Button type="button" variant="outline" size="sm" className="self-start" disabled={pending || rows.length >= 20} onClick={() => setRows([...rows, emptyRow()])}>
          <PlusIcon /> Agregar {type === 'PRESCRIPTION' ? 'medicamento' : 'estudio'}
        </Button>
      )}

      {type === 'REST_NOTE' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={errorOf('startDate') ? true : undefined}>
            <FieldLabel htmlFor="startDate">A partir del</FieldLabel>
            <Input id="startDate" type="date" value={start} disabled={pending} onChange={(event) => setStart(event.target.value)} {...invalid('startDate')} />
            {showError('startDate')}
          </Field>
          <Field data-invalid={errorOf('days') ? true : undefined}>
            <FieldLabel htmlFor="days">Días de reposo</FieldLabel>
            <Input id="days" type="number" min={1} max={180} value={days} disabled={pending} onChange={(event) => setDays(event.target.value)} {...invalid('days')} />
            {showError('days')}
          </Field>
        </div>
      )}

      <Field data-invalid={errorOf(textName) ? true : undefined}>
        <FieldLabel htmlFor={textName}>
          <span>{columns ? <>{type === 'PRESCRIPTION' ? 'Indicaciones' : 'Notas para el laboratorio o gabinete'}{optional}</> : 'Contenido'}</span>
        </FieldLabel>
        <Textarea id={textName} rows={columns ? 4 : 9} maxLength={columns ? 2000 : 5000} value={text} disabled={pending}
          onChange={(event) => setText(event.target.value)} {...invalid(textName)} />
        {showError(textName)}
        {(type === 'CERTIFICATE' || type === 'REST_NOTE' || type === 'ATTENDANCE') && (
          <FieldDescription>El diagnóstico no se incluye: agrégalo solo si el paciente lo autoriza.</FieldDescription>
        )}
      </Field>
    </IssueLayout>
  );
}
