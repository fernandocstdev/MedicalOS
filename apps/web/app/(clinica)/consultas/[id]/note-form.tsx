'use client';

import { PlusIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { ContextLayout } from '@/components/context-layout';
import { EncounterStatusChip } from '@/components/encounter-status';
import { Section } from '@/components/section';
import { DiagnosisInput } from '@/components/diagnosis-input';
import { SpecialtyFields } from '@/components/specialty-fields';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatTime } from '@/lib/agenda';
import {
  appendDiagnoses, appendText, MAX_DIAGNOSES, NOTE_FIELDS, REQUIRED_LABELS, REUSABLE_FIELDS,
  type Diagnosis, type EncounterNote, type FrequentDiagnosis, type NoteFieldName, type NoteTemplate, type NoteTexts,
} from '@/lib/encounters';
import { formChangesBetween, toFormInputs, type EncounterForm, type FormInputs } from '@/lib/specialty-form';
import { useUnsavedWarning } from '@/lib/use-unsaved-warning';
import { cn } from '@/lib/utils';
import { completeEncounter, saveNote, type NoteChanges, type NoteResult } from '../actions';
import { useFinishActions } from './finish-actions';
import { NoteTemplates } from './note-templates';
import { PreviousNote } from './previous-note';

/** Campo dentro de un renglón: sin caja hasta que se usa */
const BARE = 'border-transparent bg-transparent px-2 -ml-2 hover:bg-muted focus-visible:bg-card';

type Values = Record<NoteFieldName, string>;
interface Draft { values: Values; diagnoses: Diagnosis[]; form: FormInputs }

const toDraft = (note: EncounterNote, form: EncounterForm | null): Draft => ({
  values:    Object.fromEntries(NOTE_FIELDS.map(({ name }) => [name, note[name] ?? ''])) as Values,
  diagnoses: note.diagnoses,
  form:      form ? toFormInputs(form) : {},
});

/** Lo que cambió entre lo guardado y lo capturado. Un renglón de diagnóstico vacío no cuenta. */
function changesBetween(saved: Draft, current: Draft): NoteChanges {
  const changes: NoteChanges = {};
  for (const { name } of NOTE_FIELDS) {
    if (saved.values[name].trim() !== current.values[name].trim()) changes[name] = current.values[name];
  }
  const diagnoses = current.diagnoses.filter((item) => item.description.trim() || item.cie10Code?.trim());
  if (JSON.stringify(diagnoses) !== JSON.stringify(saved.diagnoses)) changes.diagnoses = diagnoses;
  const form = formChangesBetween(saved.form, current.form);
  if (Object.keys(form).length > 0) changes.form = form;
  return changes;
}

/** Lo obligatorio que aún no está, aunque no se haya guardado. */
const missingIn = ({ values, diagnoses }: Draft): string[] => [
  ...NOTE_FIELDS.filter(({ name, required }) => required && !values[name].trim()).map(({ name }) => name),
  ...(diagnoses.some((item) => item.description.trim()) ? [] : ['diagnoses']),
];

interface Props {
  encounterId: string;
  patientId:   string;
  /** Cita que se atiende, si la hay */
  appointmentId: string | null;
  note:        EncounterNote;
  form:        EncounterForm | null;
  specialty:   string;
  frequent:    FrequentDiagnosis[];
  templates:   NoteTemplate[];
  /** Consulta anterior del apartado: cuándo fue y con quién */
  previous:    { id: string; date: string; provider: string } | null;
  timeZone:    string;
  /** Quién es el paciente, en el encabezado */
  identity:    ReactNode;
  /** Botones del encabezado, además de guardar y terminar */
  actions:     ReactNode;
  /** Especialidad, médico y fecha, sobre la nota */
  about:       ReactNode;
  /** Odontograma: va con la exploración */
  chart:       ReactNode;
  /** Lo que sigue a la nota */
  after:       ReactNode;
  /** Contexto del paciente, a la derecha */
  aside:       ReactNode;
}

/** Consulta en borrador: la nota se guarda las veces que haga falta y al terminar se completa, que la firma, o se cancela. */
export function NoteForm({ encounterId, patientId, appointmentId, note, form, specialty, frequent, templates, previous, timeZone, identity, actions, about, chart, after, aside }: Props) {
  const [saved, setSaved]     = useState(() => toDraft(note, form));
  const [current, setCurrent] = useState(saved);
  const [result, setResult]   = useState<NoteResult | null>(null);
  const [task, setTask]       = useState<'save' | 'complete' | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fields = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const dirty = Object.keys(changesBetween(saved, current)).length > 0;

  useUnsavedWarning(dirty, 'La nota tiene cambios sin guardar. ¿Salir sin guardarlos?');

  // Los botones están arriba: si algo falló, se lleva la vista hasta ahí
  useEffect(() => {
    if (!result || result.ok) return;
    const invalid = fields.current?.querySelector<HTMLElement>('[aria-invalid=true]');
    if (invalid) {
      invalid.focus({ preventScroll: true });
      // Al centro: arriba lo taparía el encabezado fijo
      invalid.scrollIntoView({ block: 'center' });
    }
    else fields.current?.querySelector('[role=alert]')?.scrollIntoView({ block: 'nearest' });
  }, [result]);

  const run = (next: 'save' | 'complete') => {
    setTask(next);
    startTransition(async () => {
      // Sin renglones vacíos, para que los índices de los errores coincidan con lo que se ve
      const draft = { ...current, diagnoses: current.diagnoses.filter((item) => item.description.trim() || item.cie10Code?.trim()) };
      setCurrent(draft);
      let outcome = await saveNote(encounterId, changesBetween(saved, draft));
      if (outcome.ok) {
        setSaved(draft);
        setSavedAt(new Date().toISOString());
        // El botón de guardar desaparece: que el foco no se pierda
        if (next === 'save') status.current?.focus();
        if (next === 'complete') outcome = await completeEncounter(encounterId);
      }
      setResult(outcome);
      setTask(null);
    });
  };

  const error = (name: string) => result?.fieldErrors?.[name];
  const edit = (change: Partial<Draft>) => { setResult(null); setCurrent((draft) => ({ ...draft, ...change })); };
  const setDiagnoses = (diagnoses: Diagnosis[]) => edit({
    // Siempre hay un principal: si se quitó, lo es el primero
    diagnoses: diagnoses.length > 0 && !diagnoses.some((item) => item.isPrimary)
      ? diagnoses.map((item, i) => ({ ...item, isPrimary: i === 0 })) : diagnoses,
  });
  const updateDiagnosis = (index: number, change: Partial<Diagnosis>) =>
    setDiagnoses(current.diagnoses.map((item, i) => (i === index ? { ...item, ...change } : item)));

  /** Trae texto de una plantilla o de otra consulta: se suma a lo escrito, nunca lo reemplaza. */
  const add = (texts: Partial<NoteTexts>, diagnoses: Diagnosis[] = []) => {
    const values = { ...current.values };
    for (const { name } of REUSABLE_FIELDS) if (texts[name]) values[name] = appendText(values[name], texts[name]);
    edit({ values, diagnoses: appendDiagnoses(current.diagnoses.filter((item) => item.description.trim() || item.cie10Code?.trim()), diagnoses) });
  };

  const textField = ({ name, label, rows, max, required, placeholder }: (typeof NOTE_FIELDS)[number]) => (
    <Field key={name} data-invalid={error(name) ? true : undefined}>
      <FieldLabel htmlFor={name}>
        {label}{!required && <span className="font-normal text-muted-foreground"> (opcional)</span>}
      </FieldLabel>
      <Textarea id={name} rows={rows} style={{ minHeight: `calc(${rows}lh + 1.125rem)` }} maxLength={max} placeholder={placeholder} value={current.values[name]} disabled={pending}
        onChange={(event) => edit({ values: { ...current.values, [name]: event.target.value } })}
        aria-invalid={error(name) ? true : undefined} aria-describedby={error(name) ? `${name}-error` : undefined} />
      {error(name) && <FieldError id={`${name}-error`}>{error(name)}</FieldError>}
    </Field>
  );
  const planIndex = NOTE_FIELDS.findIndex(({ name }) => name === 'plan');

  const missing = missingIn(current);
  const finish  = useFinishActions({
    encounterId, patientId, appointmentId, pending, dental: Boolean(chart), missing: missing.map((name) => REQUIRED_LABELS[name]), completing: task === 'complete',
    onComplete:   () => run('complete'),
    onError:      (error) => setResult({ ok: false, error }),
    onIncomplete: () => setResult({
      ok: false, error: 'Falta lo obligatorio para completar la consulta. Está marcado en la nota.',
      fieldErrors: Object.fromEntries(missing.map((name) => [name, name === 'diagnoses' ? 'Agrega al menos un diagnóstico' : 'Requerido'])),
    }),
  });

  return (
    <ContextLayout asideLabel="Contexto del paciente" identity={identity} aside={
      <>
        {aside}
        {previous && (
          <Section title="Última consulta" action={
            <PreviousNote encounterId={previous.id} label={`${previous.date} con ${previous.provider}`} disabled={pending} onAdd={add} />
          }>
            <p className="text-muted-foreground tabular-nums">{previous.date} con {previous.provider}. <Link href={`/consultas/${previous.id}`} className="link whitespace-nowrap">Ver consulta</Link></p>
          </Section>
        )}
      </>
    } actions={
      <>
        <p ref={status} role="status" tabIndex={-1} className="mr-1 text-xs text-muted-foreground tabular-nums outline-none">
          {dirty ? 'Cambios sin guardar' : savedAt ? `Guardado a las ${formatTime(savedAt, timeZone)}` : <EncounterStatusChip status="DRAFT" />}
        </p>
        {(dirty || task === 'save') && (
          <Button type="button" variant="outline" disabled={pending} onClick={() => run('save')}>{task === 'save' ? 'Guardando…' : 'Guardar'}</Button>
        )}
        {actions}
        {finish.header}
      </>
    }>
      <div ref={fields} className="flex flex-col gap-4.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          {about}
          <NoteTemplates encounterId={encounterId} templates={templates} values={current.values} disabled={pending} onAdd={add} />
        </div>
        {result?.error && <Alert variant="destructive" className="scroll-mt-40"><AlertDescription>{result.error}</AlertDescription></Alert>}
        {NOTE_FIELDS.slice(0, planIndex).map(textField)}

        {form && (
          <SpecialtyFields title={specialty} definition={form.definition} values={current.form} disabled={pending} error={(key) => error(`form.${key}`)}
            onChange={(key, value) => edit({ form: { ...current.form, [key]: value } })} />
        )}
        {chart}

        <fieldset disabled={pending} className="min-w-0">
          <legend className="text-xs text-muted-foreground">Diagnósticos</legend>
          {current.diagnoses.map((item, index) => {
            const codeError = error(`diagnoses.${index}.cie10Code`);
            const textError = error(`diagnoses.${index}.description`);
            return (
              <div key={index} className="border-b py-1">
                <div className="flex flex-wrap items-center gap-x-2">
                  <DiagnosisInput label={`Diagnóstico ${index + 1}`} value={item.description} invalid={Boolean(textError)}
                    className={cn('min-w-0 flex-1', current.diagnoses.length > 1 && 'max-sm:basis-full')} inputClassName={BARE}
                    options={frequent.filter((option) => !current.diagnoses.some((used) => used.description === option.description && used.cie10Code === option.cie10Code))}
                    onChange={(description) => updateDiagnosis(index, { description })} onPick={(picked) => updateDiagnosis(index, picked)} />
                  {current.diagnoses.length > 1 && (
                    <label className="flex min-h-9 items-center gap-1.5 px-2 text-muted-foreground has-checked:text-foreground">
                      <input type="radio" name="primary-diagnosis" checked={item.isPrimary} className="accent-primary"
                        onChange={() => setDiagnoses(current.diagnoses.map((other, i) => ({ ...other, isPrimary: i === index })))} />
                      Principal
                    </label>
                  )}
                  <Input aria-label={`Código CIE-10 del diagnóstico ${index + 1}`} value={item.cie10Code ?? ''} maxLength={6} placeholder="CIE-10"
                    className={`w-20 text-muted-foreground tabular-nums max-sm:ml-auto sm:text-right ${BARE}`} aria-invalid={codeError ? true : undefined}
                    onChange={(event) => updateDiagnosis(index, { cie10Code: event.target.value || null })} />
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Quitar diagnóstico ${index + 1}`}
                    onClick={() => setDiagnoses(current.diagnoses.filter((_, i) => i !== index))}>
                    <XIcon />
                  </Button>
                </div>
                {(textError || codeError) && <FieldError className="pb-1.5">{textError ?? codeError}</FieldError>}
              </div>
            );
          })}
          {error('diagnoses') && <FieldError className="pt-1.5">{error('diagnoses')}</FieldError>}
          <Button type="button" variant="ghost" className="mt-1 -ml-2.5" disabled={current.diagnoses.length >= MAX_DIAGNOSES}
            onClick={() => setDiagnoses([...current.diagnoses, { cie10Code: null, description: '', isPrimary: current.diagnoses.length === 0 }])}>
            <PlusIcon /> Agregar diagnóstico
          </Button>
        </fieldset>

        {NOTE_FIELDS.slice(planIndex).map(textField)}
        {finish.footer}
      </div>
      {after}
    </ContextLayout>
  );
}
