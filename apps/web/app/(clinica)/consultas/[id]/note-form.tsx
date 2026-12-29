'use client';

import { PlusIcon, XIcon } from 'lucide-react';
import { useState, useTransition } from 'react';
import { DiagnosisInput } from '@/components/diagnosis-input';
import { SpecialtyFields } from '@/components/specialty-fields';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  appendDiagnoses, appendText, MAX_DIAGNOSES, NOTE_FIELDS, REUSABLE_FIELDS,
  type Diagnosis, type EncounterNote, type FrequentDiagnosis, type NoteFieldName, type NoteTemplate, type NoteTexts,
} from '@/lib/encounters';
import { formChangesBetween, toFormInputs, type EncounterForm, type FormInputs } from '@/lib/specialty-form';
import { useUnsavedWarning } from '@/lib/use-unsaved-warning';
import { saveNote, signNote, type NoteChanges, type NoteResult } from '../actions';
import { NoteTemplates } from './note-templates';
import { PreviousNote } from './previous-note';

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

/** Nota de la consulta en borrador: se guarda las veces que haga falta y se firma al terminar. */
export function NoteForm({ encounterId, note, form, specialty, frequent, templates, previous }: {
  encounterId: string; note: EncounterNote; form: EncounterForm | null; specialty: string; frequent: FrequentDiagnosis[];
  templates: NoteTemplate[];
  /** Consulta anterior del apartado, con el texto que la identifica */
  previous: { id: string; label: string } | null;
}) {
  const [saved, setSaved]     = useState(() => toDraft(note, form));
  const [current, setCurrent] = useState(saved);
  const [result, setResult]   = useState<NoteResult | null>(null);
  const [task, setTask]       = useState<'save' | 'sign' | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = Object.keys(changesBetween(saved, current)).length > 0;

  useUnsavedWarning(dirty, 'La nota tiene cambios sin guardar. ¿Salir sin guardarlos?');

  const run = (next: 'save' | 'sign') => {
    setTask(next);
    startTransition(async () => {
      // Sin renglones vacíos, para que los índices de los errores coincidan con lo que se ve
      const draft = { ...current, diagnoses: current.diagnoses.filter((item) => item.description.trim() || item.cie10Code?.trim()) };
      setCurrent(draft);
      let outcome = await saveNote(encounterId, changesBetween(saved, draft));
      if (outcome.ok) {
        setSaved(draft);
        if (next === 'sign') outcome = await signNote(encounterId);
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
      <Textarea id={name} rows={rows} maxLength={max} placeholder={placeholder} value={current.values[name]} disabled={pending}
        onChange={(event) => edit({ values: { ...current.values, [name]: event.target.value } })}
        aria-invalid={error(name) ? true : undefined} aria-describedby={error(name) ? `${name}-error` : undefined} />
      {error(name) && <FieldError id={`${name}-error`}>{error(name)}</FieldError>}
    </Field>
  );
  const planIndex = NOTE_FIELDS.findIndex(({ name }) => name === 'plan');

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Nota de la consulta</CardTitle>
        <div className="flex flex-wrap gap-2">
          {previous && <PreviousNote encounterId={previous.id} label={previous.label} disabled={pending} onAdd={add} />}
          <NoteTemplates encounterId={encounterId} templates={templates} values={current.values} disabled={pending} onAdd={add} />
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {NOTE_FIELDS.slice(0, planIndex).map(textField)}

        {form && (
          <SpecialtyFields title={specialty} definition={form.definition} values={current.form} disabled={pending} error={(key) => error(`form.${key}`)}
            onChange={(key, value) => edit({ form: { ...current.form, [key]: value } })} />
        )}

        <fieldset className="flex flex-col gap-3" disabled={pending}>
          <legend className="mb-2 text-sm font-medium">Diagnósticos</legend>
          {current.diagnoses.map((item, index) => {
            const codeError = error(`diagnoses.${index}.cie10Code`);
            const textError = error(`diagnoses.${index}.description`);
            return (
              <div key={index} className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DiagnosisInput label={`Diagnóstico ${index + 1}`} value={item.description} invalid={Boolean(textError)}
                    className="basis-full sm:flex-1 sm:basis-0"
                    options={frequent.filter((option) => !current.diagnoses.some((used) => used.description === option.description && used.cie10Code === option.cie10Code))}
                    onChange={(description) => updateDiagnosis(index, { description })} onPick={(picked) => updateDiagnosis(index, picked)} />
                  <Input aria-label={`Código CIE-10 del diagnóstico ${index + 1}`} value={item.cie10Code ?? ''} maxLength={6} placeholder="CIE-10"
                    className="w-24" aria-invalid={codeError ? true : undefined}
                    onChange={(event) => updateDiagnosis(index, { cie10Code: event.target.value || null })} />
                  <label className="flex items-center gap-1.5 text-sm">
                    <input type="radio" name="primary-diagnosis" checked={item.isPrimary} className="accent-primary"
                      onChange={() => setDiagnoses(current.diagnoses.map((other, i) => ({ ...other, isPrimary: i === index })))} />
                    Principal
                  </label>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Quitar diagnóstico ${index + 1}`}
                    onClick={() => setDiagnoses(current.diagnoses.filter((_, i) => i !== index))}>
                    <XIcon />
                  </Button>
                </div>
                {(textError || codeError) && <FieldError>{textError ?? codeError}</FieldError>}
              </div>
            );
          })}
          {error('diagnoses') && <FieldError>{error('diagnoses')}</FieldError>}
          <Button type="button" variant="outline" size="sm" className="self-start" disabled={current.diagnoses.length >= MAX_DIAGNOSES}
            onClick={() => setDiagnoses([...current.diagnoses, { cie10Code: null, description: '', isPrimary: current.diagnoses.length === 0 }])}>
            <PlusIcon /> Agregar diagnóstico
          </Button>
        </fieldset>

        {NOTE_FIELDS.slice(planIndex).map(textField)}
        {result?.error && <Alert variant="destructive"><AlertDescription>{result.error}</AlertDescription></Alert>}
      </CardContent>
      <CardFooter className="flex-wrap justify-end gap-2 border-t">
        <p role="status" className="mr-auto text-sm text-muted-foreground">
          {dirty ? 'Cambios sin guardar' : result?.ok ? 'Guardado' : ''}
        </p>
        <Button type="button" variant="outline" disabled={pending || !dirty} onClick={() => run('save')}>
          {task === 'save' ? 'Guardando…' : 'Guardar borrador'}
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" disabled={pending}>{task === 'sign' ? 'Firmando…' : 'Firmar y terminar'}</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Firmar esta consulta?</AlertDialogTitle>
              <AlertDialogDescription>
                La nota, el formulario, los diagnósticos y los signos vitales ya no se podrán cambiar. Las correcciones se agregan como adenda.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Volver</AlertDialogCancel>
              <AlertDialogAction onClick={() => run('sign')}>Firmar consulta</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardFooter>
    </Card>
  );
}
