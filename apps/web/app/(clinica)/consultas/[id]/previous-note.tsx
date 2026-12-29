'use client';

import { HistoryIcon } from 'lucide-react';
import { useRef, useState, useTransition } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { diagnosisText, REUSABLE_FIELDS, type Diagnosis, type EncounterNote, type NoteTexts } from '@/lib/encounters';
import { loadNote } from '../actions';

type Part = keyof NoteTexts | 'diagnoses';
/** Lo que suele seguir igual. El padecimiento y la exploración son de cada día: se eligen a propósito. */
const USUAL: Part[] = ['diagnoses', 'plan', 'prognosis'];

interface Props {
  encounterId: string;
  /** `12 nov 2026, 10:00 con Dra. Méndez` */
  label:       string;
  disabled:    boolean;
  onAdd:       (texts: Partial<NoteTexts>, diagnoses: Diagnosis[]) => void;
}

/** Trae a la nota lo que se elija de la consulta anterior del paciente. */
export function PreviousNote({ encounterId, label, disabled, onAdd }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen]     = useState(false);
  const [note, setNote]     = useState<EncounterNote | null>(null);
  const [error, setError]   = useState<string | null>(null);
  const [chosen, setChosen] = useState<Part[]>([]);
  const [, startLoading]    = useTransition();

  const change = (next: boolean) => {
    setOpen(next);
    if (!next) return;
    setChosen(USUAL);
    setError(null);
    if (!note) startLoading(async () => {
      const result = await loadNote(encounterId);
      setNote(result.note ?? null);
      setError(result.error ?? null);
    });
  };

  const parts: { key: Part; label: string; text: string }[] = note ? [
    ...(note.diagnoses.length > 0 ? [{ key: 'diagnoses' as const, label: 'Diagnósticos', text: note.diagnoses.map(diagnosisText).join('\n') }] : []),
    ...REUSABLE_FIELDS.flatMap(({ name, label: title }) => (note[name] ? [{ key: name, label: title, text: note[name] }] : [])),
  ] : [];
  const picked = parts.filter(({ key }) => chosen.includes(key));

  const add = () => {
    onAdd(Object.fromEntries(picked.flatMap(({ key, text }) => (key === 'diagnoses' ? [] : [[key, text]]))),
      chosen.includes('diagnoses') ? note?.diagnoses ?? [] : []);
    setOpen(false);
  };

  return (
    <Sheet open={open} onOpenChange={change}>
      <Button type="button" variant="outline" size="sm" disabled={disabled} ref={button} onClick={() => change(true)}><HistoryIcon /> Consulta anterior</Button>
      {/* Al cerrar, el foco vuelve al botón: no hay un Trigger de Radix que lo haga */}
      <SheetContent onCloseAutoFocus={(event) => { event.preventDefault(); button.current?.focus(); }}>
        <header className="flex flex-col gap-1 px-6 pt-6 pr-16 pb-4">
          <SheetTitle className="text-lg font-medium">Consulta anterior</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">{label}. Elige qué traer; se agrega sin borrar lo que ya escribiste.</SheetDescription>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pb-6">
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          {!note && !error && <p role="status" className="text-sm text-muted-foreground">Cargando…</p>}
          {parts.map(({ key, label: title, text }) => (
            <label key={key} className="flex cursor-pointer items-start gap-3 text-sm">
              <Checkbox className="mt-0.5" checked={chosen.includes(key)}
                onCheckedChange={(on) => setChosen((current) => (on === true ? [...current, key] : current.filter((item) => item !== key)))} />
              <span className="min-w-0">
                <span className="block font-medium">{title}</span>
                <span className="block whitespace-pre-line text-muted-foreground wrap-anywhere">{text}</span>
              </span>
            </label>
          ))}
        </div>
        <footer className="flex justify-end border-t px-6 py-4">
          <Button type="button" disabled={picked.length === 0} onClick={add}>Agregar a la nota</Button>
        </footer>
      </SheetContent>
    </Sheet>
  );
}
