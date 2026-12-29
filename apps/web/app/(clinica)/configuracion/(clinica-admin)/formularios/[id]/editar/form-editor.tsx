'use client';

import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { publishFormSchema, type FormDefinition } from '@medicalos/validations';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { newField, newSection, toDefinition, toDraftErrors, toDraftSections, typeLabel, type ClinicForm, type DraftErrors, type DraftField, type DraftSection } from '@/lib/clinic-forms';
import { useUnsavedWarning } from '@/lib/use-unsaved-warning';
import { publishForm } from '../../actions';
import { FormPreview } from '../../form-preview';
import { FieldEditor } from './field-editor';

const START: DraftSection[] = [newSection('section-0', 'new-0')];

function moved<T>(items: T[], index: number, step: -1 | 1): T[] {
  const next = [...items];
  [next[index], next[index + step]] = [next[index + step], next[index]];
  return next;
}

/** Secciones y campos de un formulario: agregar, quitar, renombrar y reordenar. Nada se guarda hasta el final. */
export function FormEditor({ form }: { form: ClinicForm }) {
  const [initial]                 = useState(() => (form.definition ? toDraftSections(form.definition) : START));
  const [sections, setSections]   = useState(initial);
  const [open, setOpen]           = useState<string[]>(() => (form.definition ? [] : ['new-0']));
  const [errors, setErrors]       = useState<DraftErrors>({});
  const [preview, setPreview]     = useState<FormDefinition | null>(null);
  const [removed, setRemoved]     = useState<{ text: string; before: DraftSection[] } | null>(null);
  const [pending, startTransition] = useTransition();
  const nextId = useRef(1);
  const focus  = useRef<string[]>([]);
  const dirty  = JSON.stringify(sections) !== JSON.stringify(initial);
  useUnsavedWarning(dirty, 'El formulario tiene cambios sin guardar. ¿Salir sin guardarlos?');

  // Después de mover, agregar o fallar, el foco va al primero de estos que se pueda usar
  useEffect(() => {
    if (focus.current.length === 0) return;
    const target = focus.current.map((id) => document.getElementById(id)).find((element) => element && !(element as HTMLButtonElement).disabled);
    focus.current = [];
    target?.focus();
  });

  const change = (next: DraftSection[]) => { setRemoved(null); setSections(next); };
  const remove = (text: string, next: DraftSection[]) => { setRemoved({ text, before: sections }); setSections(next); };
  const newId  = () => `new-${nextId.current++}`;
  const editSection = (id: string, patch: Partial<DraftSection>) => change(sections.map((section) => (section.id === id ? { ...section, ...patch } : section)));
  const clearErrors = (id: string) => setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== 'form' && !key.startsWith(`${id}.`))));

  const showErrors = (issues: Parameters<typeof toDraftErrors>[1]) => {
    const found = toDraftErrors(sections, issues);
    const [first] = Object.keys(found);
    setErrors(found);
    setOpen((current) => [...current, ...sections.flatMap(({ fields }) => fields).filter(({ id }) => Object.keys(found).some((key) => key.startsWith(`${id}.`))).map(({ id }) => id)]);
    setPreview(null);
    focus.current = [first.replace('.', '-')];
  };

  /** Lo escrito, si es válido; si no, muestra qué falta. */
  const validated = () => {
    const input  = { version: form.version, definition: toDefinition(sections) };
    const parsed = publishFormSchema.safeParse(input);
    if (parsed.success) { setErrors({}); return input; }
    showErrors(parsed.error.issues);
    return null;
  };

  const togglePreview = () => {
    if (preview) return setPreview(null);
    const input = validated();
    if (!input) return;
    // Los campos nuevos aún no tienen clave: para verlos basta su id
    const ids = sections.map(({ fields }) => fields.map(({ id }) => id));
    setPreview({ sections: input.definition.sections.map((section, s) => ({ ...section, fields: section.fields.map((field, f) => ({ ...field, key: ids[s][f] })) })) });
  };

  const save = () => {
    const input = validated();
    if (!input) return;
    startTransition(async () => {
      const result = await publishForm(form.id, input);
      if (result?.issues) showErrors(result.issues);
      else if (result?.error) setErrors({ form: result.error });
    });
  };

  const moveSection = (index: number, step: -1 | 1) => {
    const { id } = sections[index];
    focus.current = step < 0 ? [`${id}-up`, `${id}-down`] : [`${id}-down`, `${id}-up`];
    change(moved(sections, index, step));
  };
  const moveField = (section: DraftSection, index: number, step: -1 | 1) => {
    const { id } = section.fields[index];
    focus.current = step < 0 ? [`${id}-up`, `${id}-down`] : [`${id}-down`, `${id}-up`];
    editSection(section.id, { fields: moved(section.fields, index, step) });
  };
  const moveToSection = (field: DraftField, from: string, to: string) => {
    focus.current = [`${field.id}-section`];
    change(sections.map((section) => {
      if (section.id === from) return { ...section, fields: section.fields.filter(({ id }) => id !== field.id) };
      return section.id === to ? { ...section, fields: [...section.fields, field] } : section;
    }));
  };
  const addField = (section: DraftSection) => {
    const field = newField(newId());
    focus.current = [`${field.id}-label`];
    setOpen((current) => [...current, field.id]);
    clearErrors(section.id);
    editSection(section.id, { fields: [...section.fields, field] });
  };
  const addSection = () => {
    const section = newSection(newId(), newId());
    focus.current = [`${section.id}-title`];
    setOpen((current) => [...current, section.fields[0].id]);
    change([...sections, section]);
  };

  return (
    <div className="flex flex-col gap-6">
      {preview ? <FormPreview title={form.name} definition={preview} /> : (
        <>
          {sections.map((section, s) => {
            const titleError = errors[`${section.id}.title`];
            const name = section.title.trim() || `Sección ${s + 1}`;
            return (
              <Card key={section.id} role="group" aria-label={name}>
                <CardContent className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-end gap-2">
                    <Field data-invalid={titleError ? true : undefined} className="min-w-48 flex-1">
                      <FieldLabel htmlFor={`${section.id}-title`}>Nombre de la sección</FieldLabel>
                      <Input id={`${section.id}-title`} value={section.title} maxLength={120} disabled={pending} autoComplete="off" placeholder="Hábitos, exploración, seguimiento…"
                        aria-invalid={titleError ? true : undefined} aria-describedby={titleError ? `${section.id}-title-error` : undefined}
                        onChange={(event) => { clearErrors(section.id); editSection(section.id, { title: event.target.value }); }} />
                      {titleError && <FieldError id={`${section.id}-title-error`}>{titleError}</FieldError>}
                    </Field>
                    <div className="flex self-end">
                      <Button id={`${section.id}-up`} type="button" variant="ghost" size="icon-lg" aria-label={`Subir ${name}`} disabled={pending || s === 0} onClick={() => moveSection(s, -1)}><ArrowUpIcon /></Button>
                      <Button id={`${section.id}-down`} type="button" variant="ghost" size="icon-lg" aria-label={`Bajar ${name}`} disabled={pending || s === sections.length - 1} onClick={() => moveSection(s, 1)}><ArrowDownIcon /></Button>
                      <Button type="button" variant="ghost" size="icon-lg" aria-label={`Quitar ${name}`} disabled={pending || sections.length === 1}
                        onClick={() => { focus.current = ['undo-remove']; remove(`Se quitó la sección “${name}”.`, sections.filter(({ id }) => id !== section.id)); }}><Trash2Icon /></Button>
                    </div>
                  </div>

                  <ul className="flex flex-col divide-y border-y empty:hidden">
                    {section.fields.map((field, f) => {
                      const label  = field.label.trim() || 'Campo sin nombre';
                      const isOpen = open.includes(field.id);
                      return (
                        <li key={field.id}>
                          <div className="flex items-center gap-1 py-1">
                            <button type="button" aria-expanded={isOpen} aria-controls={`${field.id}-editor`}
                              className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-md text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                              onClick={() => setOpen(isOpen ? open.filter((id) => id !== field.id) : [...open, field.id])}>
                              <ChevronDownIcon aria-hidden="true" className={`size-4 shrink-0 text-muted-foreground ${isOpen ? '' : '-rotate-90'}`} />
                              <span className="min-w-0 wrap-anywhere">
                                <span className="font-medium">{label}</span>
                                <span className="block text-xs text-muted-foreground">{summary(field)}</span>
                              </span>
                            </button>
                            <Button id={`${field.id}-up`} type="button" variant="ghost" size="icon" aria-label={`Subir ${label}`} disabled={pending || f === 0} onClick={() => moveField(section, f, -1)}><ArrowUpIcon /></Button>
                            <Button id={`${field.id}-down`} type="button" variant="ghost" size="icon" aria-label={`Bajar ${label}`} disabled={pending || f === section.fields.length - 1} onClick={() => moveField(section, f, 1)}><ArrowDownIcon /></Button>
                            <Button type="button" variant="ghost" size="icon" aria-label={`Quitar ${label}`} disabled={pending}
                              onClick={() => {
                                focus.current = ['undo-remove'];
                                remove(`Se quitó “${label}”.`, sections.map((item) => (item.id === section.id ? { ...item, fields: item.fields.filter(({ id }) => id !== field.id) } : item)));
                              }}><Trash2Icon /></Button>
                          </div>
                          {isOpen && (
                            <FieldEditor field={field} errors={errors} disabled={pending}
                              sections={sections.map(({ id, title }, index) => ({ id, name: title.trim() || `Sección ${index + 1}` }))} sectionId={section.id}
                              onMove={(to) => moveToSection(field, section.id, to)}
                              onChange={(patch) => {
                                clearErrors(field.id);
                                editSection(section.id, { fields: section.fields.map((item) => (item.id === field.id ? { ...item, ...patch } : item)) });
                              }} />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {errors[`${section.id}.fields`] && <p role="alert" className="text-sm text-destructive">{errors[`${section.id}.fields`]}</p>}
                  <Button id={`${section.id}-fields`} type="button" variant="outline" size="sm" className="self-start" disabled={pending} onClick={() => addField(section)}><PlusIcon /> Agregar campo</Button>
                </CardContent>
              </Card>
            );
          })}
          <Button type="button" variant="outline" className="self-start" disabled={pending} onClick={addSection}><PlusIcon /> Agregar sección</Button>
        </>
      )}

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-col gap-3 border-t bg-card px-1 py-3">
        {removed && (
          <p role="status" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {removed.text}
            <Button id="undo-remove" type="button" variant="ghost" size="sm" onClick={() => change(removed.before)}>Deshacer</Button>
          </p>
        )}
        {errors.form && <Alert variant="destructive"><AlertDescription>{errors.form}</AlertDescription></Alert>}
        {!errors.form && Object.keys(errors).length > 0 && <p role="alert" className="text-sm text-destructive">Revisa los campos marcados.</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="ghost"><Link href={`/configuracion/formularios/${form.id}`}>Cancelar</Link></Button>
          <Button type="button" variant="outline" disabled={pending} onClick={togglePreview}>{preview ? 'Seguir editando' : 'Vista previa'}</Button>
          <Button type="button" disabled={pending || !dirty} onClick={save}>{pending ? 'Guardando…' : 'Guardar'}</Button>
        </div>
      </div>
    </div>
  );
}

function summary(field: DraftField): string {
  const text = typeLabel(field.type);
  if (field.type === 'select' || field.type === 'multiselect') return `${text} · ${field.options.split('\n').filter((option) => option.trim()).join(', ') || 'sin opciones'}`;
  if (field.type === 'scale') return `${text} · ${field.min} a ${field.max}`;
  return field.type === 'number' && field.unit.trim() ? `${text} · ${field.unit}` : text;
}
