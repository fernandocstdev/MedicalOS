'use client';

import { FileTextIcon, Trash2Icon } from 'lucide-react';
import { useRef, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { REUSABLE_FIELDS, type NoteTemplate, type NoteTexts, type ReusableField } from '@/lib/encounters';
import { removeTemplate, saveTemplate } from '../actions';

interface Props {
  encounterId: string;
  templates:   NoteTemplate[];
  /** Lo escrito en la nota, para guardarlo como plantilla */
  values:      Record<ReusableField, string>;
  disabled:    boolean;
  onAdd:       (texts: Partial<NoteTexts>) => void;
}

/** Plantillas del médico: usar una, guardar lo escrito como otra o eliminarlas. */
export function NoteTemplates({ encounterId, templates, values, disabled, onAdd }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen]         = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError]       = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const change = (next: boolean) => { setOpen(next); setRemoving(null); setError(null); };
  const remove = (id: string) => startTransition(async () => {
    setError(await removeTemplate(encounterId, id));
    setRemoving(null);
  });

  return (
    <Sheet open={open} onOpenChange={change}>
      <Button type="button" variant="ghost" size="sm" className="-mr-2.5" disabled={disabled} ref={button} onClick={() => change(true)}><FileTextIcon /> Plantillas</Button>
      {/* Al cerrar, el foco vuelve al botón: no hay un Trigger de Radix que lo haga */}
      <SheetContent onCloseAutoFocus={(event) => { event.preventDefault(); button.current?.focus(); }}>
        <header className="flex flex-col gap-1 px-6 pt-6 pr-16 pb-4">
          <SheetTitle className="text-lg font-medium">Plantillas</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">Solo las ves tú. Se agregan sin borrar lo que ya escribiste.</SheetDescription>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pb-6">
          {templates.length === 0 ? <p className="text-sm text-muted-foreground">Aún no tienes plantillas.</p> : (
            <ul className="flex flex-col divide-y">
              {templates.map((template) => (
                <li key={template.id} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0">
                  <span className="min-w-0 wrap-anywhere">
                    <span className="block font-medium">{template.name}</span>
                    <span className="block text-muted-foreground">{REUSABLE_FIELDS.filter(({ name }) => template[name]).map(({ label }) => label).join(', ')}</span>
                  </span>
                  {removing === template.id ? (
                    <span className="flex shrink-0 gap-1">
                      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setRemoving(null)}>Volver</Button>
                      <Button type="button" variant="destructive" size="sm" disabled={pending} onClick={() => remove(template.id)}>Eliminar</Button>
                    </span>
                  ) : (
                    <span className="flex shrink-0 gap-1">
                      <Button type="button" variant="outline" size="sm" aria-label={`Usar la plantilla ${template.name}`}
                        onClick={() => { onAdd(template); change(false); }}>Usar</Button>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Eliminar la plantilla ${template.name}`}
                        onClick={() => setRemoving(template.id)}><Trash2Icon /></Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {error && <FieldError>{error}</FieldError>}
          <SaveTemplate encounterId={encounterId} templates={templates} values={values} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function SaveTemplate({ encounterId, templates, values }: Pick<Props, 'encounterId' | 'templates' | 'values'>) {
  const [name, setName]         = useState('');
  // El padecimiento suele ser del paciente: se incluye solo si se elige
  const [excluded, setExcluded] = useState<ReusableField[]>(['currentIllness']);
  const [error, setError]       = useState<string | null>(null);
  const [saved, setSaved]       = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const written = REUSABLE_FIELDS.filter((field) => values[field.name].trim());
  const chosen  = written.filter((field) => !excluded.includes(field.name));
  const typed   = name.trim().replace(/\s+/g, ' ');
  const same    = templates.find((template) => template.name.toLowerCase() === typed.toLowerCase());

  const save = () => startTransition(async () => {
    const message = await saveTemplate(encounterId, { name, ...Object.fromEntries(chosen.map((field) => [field.name, values[field.name]])) }, same?.id);
    setError(message);
    if (message) return;
    setSaved(typed);
    setName('');
  });

  return (
    <section aria-labelledby="save-template" className="flex flex-col gap-4 border-t pt-5">
      <h3 id="save-template" className="text-sm font-medium">Guardar esta nota como plantilla</h3>
      {written.length === 0 ? <p className="text-sm text-muted-foreground">Escribe algo en la nota y guárdalo aquí para volver a usarlo.</p> : (
        <>
          <div className="flex flex-col gap-3">
            {written.map((field) => (
              <label key={field.name} className="flex cursor-pointer items-center gap-3 text-sm">
                <Checkbox checked={!excluded.includes(field.name)}
                  onCheckedChange={(on) => setExcluded((current) => (on === true ? current.filter((item) => item !== field.name) : [...current, field.name]))} />
                {field.label}
              </label>
            ))}
          </div>
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor="template-name">Nombre</FieldLabel>
            <Input id="template-name" value={name} maxLength={60} placeholder="Control de hipertensión" autoComplete="off" aria-invalid={error ? true : undefined}
              onChange={(event) => { setName(event.target.value); setError(null); setSaved(null); }} />
            {error ? <FieldError>{error}</FieldError> : (
              <FieldDescription>
                {same ? 'Ya tienes una con ese nombre: se reemplazará.' : 'Revisa que el texto no tenga datos de este paciente: lo usarás con otros.'}
              </FieldDescription>
            )}
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" disabled={pending || !typed || chosen.length === 0} onClick={save}>
              {pending ? 'Guardando…' : same ? 'Reemplazar plantilla' : 'Guardar plantilla'}
            </Button>
            <p role="status" className="text-sm text-muted-foreground wrap-anywhere">{saved && `Se guardó “${saved}”.`}</p>
          </div>
        </>
      )}
    </section>
  );
}
