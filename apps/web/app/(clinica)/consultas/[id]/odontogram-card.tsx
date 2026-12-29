'use client';

import { useState, useTransition } from 'react';
import {
  canRecord, DENTAL_CONDITION_NAMES, DENTAL_CONDITIONS, dentalStatusLabel, surfaceLabel, TOOTH_SURFACES, toothName,
  type DentalCondition, type DentalStatus, type ToothSurface,
} from '@medicalos/types';
import { DentalChart, DentalSummary, DentitionPicker } from '@/components/dental-chart';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select';
import { entryText, type DentalChartData, type DentalEntry, type DentitionView } from '@/lib/dental';
import { addDentalEntry, changeDentalEntry, type DentalChange } from '../actions';

const CHIP = 'flex min-h-10 cursor-pointer items-center justify-center rounded-lg border bg-card px-3 text-sm transition-colors hover:bg-muted/50 has-checked:border-primary has-checked:bg-primary/10 has-checked:font-medium has-disabled:cursor-not-allowed has-disabled:opacity-50 has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50';

interface Props { encounterId: string; chart: DentalChartData; canEdit: boolean; initialView: DentitionView }

/** Odontograma de la consulta. Cada registro se guarda al momento, aparte de la nota, y se puede deshacer antes de firmar. */
export function OdontogramCard({ encounterId, chart: { entries, closed }, canEdit, initialView }: Props) {
  const [view, setView]         = useState(initialView);
  const [teeth, setTeeth]       = useState<number[]>([]);
  const [multiple, setMultiple] = useState(false);
  const [message, setMessage]   = useState<{ error?: string; done?: string }>({});
  const [pending, startTransition] = useTransition();

  const select = (tooth: number) => {
    setMessage({});
    if (teeth.includes(tooth)) setTeeth(teeth.filter((item) => item !== tooth));
    else setTeeth(multiple ? [...teeth, tooth].sort((a, b) => a - b) : [tooth]);
  };
  /** Ejecuta el cambio y dice cómo salió. */
  const run = (action: () => Promise<string | null>, done: string, after?: () => void) => startTransition(async () => {
    const error = await action();
    setMessage(error ? { error } : { done });
    if (!error) after?.();
  });
  const changeEntry = (entry: DentalEntry, change: DentalChange, done: string) => run(() => changeDentalEntry(encounterId, entry.id, change), done);

  const [tooth] = teeth;
  const current = entries.filter((entry) => teeth.includes(entry.tooth));
  const closedHere = closed.filter((entry) => teeth.length === 1 && entry.tooth === tooth);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Odontograma</CardTitle>
        <CardDescription>{canEdit ? 'Elige una pieza para ver o registrar. Se guarda al momento.' : 'Como quedó en esta consulta. Elige una pieza para ver su detalle.'}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <DentitionPicker view={view} onChange={(next) => { setView(next); setTeeth([]); }} />
          {canEdit && (
            <label className="flex min-h-10 items-center gap-2 text-sm">
              <Checkbox checked={multiple} onCheckedChange={(checked) => { setMultiple(checked === true); if (!checked) setTeeth(teeth.slice(0, 1)); }} />
              Elegir varias piezas
            </label>
          )}
        </div>
        <DentalChart entries={entries} view={view} selected={teeth} disabled={pending} onSelect={select} />

        {teeth.length > 0 && (
          <section aria-labelledby="tooth-title" className="flex flex-col gap-4 rounded-xl border p-4">
            <h3 id="tooth-title" className="font-medium first-letter:uppercase">
              {teeth.length === 1 ? <>Pieza {tooth}<span className="font-normal text-muted-foreground"> · {toothName(tooth)}</span></> : `Piezas ${teeth.join(', ')}`}
            </h3>
            {teeth.length === 1 && current.length === 0 && <p className="text-sm text-muted-foreground">Sin registros.</p>}
            {teeth.length === 1 && current.length + closedHere.length > 0 && (
              <ul className="flex flex-col divide-y text-sm">
                {current.map((entry) => (
                  <EntryRow key={entry.id} entry={entry}>
                    {canEdit && entry.status === 'PLANNED' && (
                      <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => run(() => addDentalEntry(encounterId, {
                        teeth: [entry.tooth], condition: entry.condition, status: 'DONE', surfaces: entry.surface ? [entry.surface] : [],
                      }), 'Marcado como realizado.')}>Marcar realizado</Button>
                    )}
                    {canEdit && (entry.encounterId === encounterId
                      ? <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => changeEntry(entry, 'undo', 'Registro quitado.')}>Quitar</Button>
                      : <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => changeEntry(entry, 'close', 'Ya no aparece en el odontograma; queda en la historia.')}>Ya no aplica</Button>)}
                  </EntryRow>
                ))}
                {closedHere.map((entry) => (
                  <EntryRow key={entry.id} entry={entry} closed>
                    {canEdit && !entry.replaced && <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => changeEntry(entry, 'reopen', 'Vuelve a aplicar.')}>Deshacer</Button>}
                  </EntryRow>
                ))}
              </ul>
            )}
            {canEdit && <EntryForm key={teeth.join()} teeth={teeth} entries={current} pending={pending}
              onSave={(input, after) => run(() => addDentalEntry(encounterId, { ...input, teeth }), `Registrado en ${teeth.length === 1 ? `la pieza ${tooth}` : `${teeth.length} piezas`}.`, after)} />}
            {message.error && <Alert variant="destructive"><AlertDescription>{message.error}</AlertDescription></Alert>}
            <p role="status" className="text-sm text-muted-foreground empty:hidden">{message.done}</p>
          </section>
        )}

        {entries.length > 0 ? <DentalSummary entries={entries} /> : <p className="text-sm text-muted-foreground">Sin registros en el odontograma.</p>}
        {closed.length > 0 && (
          <div className="text-sm">
            <p className="text-muted-foreground">Dejó de aplicar en esta consulta</p>
            <ul>{closed.map((entry) => <li key={entry.id}><span className="font-medium tabular-nums">{entry.tooth}</span> {entryText(entry)}</li>)}</ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EntryRow({ entry, closed, children }: { entry: DentalEntry; closed?: boolean; children?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 first:pt-0">
      <div className="min-w-0 wrap-anywhere">
        <p className={closed ? 'text-muted-foreground' : 'font-medium'}>{entryText(entry)}{closed && ' · dejó de aplicar en esta consulta'}</p>
        {entry.note && <p className="text-muted-foreground">{entry.note}</p>}
      </div>
      <div className="ml-auto flex gap-1">{children}</div>
    </li>
  );
}

type EntryInput = { condition: DentalCondition; status: DentalStatus; surfaces: ToothSurface[]; note?: string };

/** Qué se registra en las piezas elegidas; solo ofrece lo que aplica a todas como están. */
function EntryForm({ teeth, entries, pending, onSave }: { teeth: number[]; entries: DentalEntry[]; pending: boolean; onSave: (input: EntryInput, after: () => void) => void }) {
  const [condition, setCondition] = useState<DentalCondition | ''>('');
  const [status, setStatus]       = useState<DentalStatus>('PLANNED');
  const [surfaces, setSurfaces]   = useState<ToothSurface[]>([]);
  const [note, setNote]           = useState('');

  const statusesFor = (name: DentalCondition) => (DENTAL_CONDITIONS[name].statuses as readonly DentalStatus[])
    .filter((item) => teeth.every((tooth) => canRecord({ condition: name, status: item }, entries.filter((entry) => entry.tooth === tooth))));
  const available = DENTAL_CONDITION_NAMES.filter((name) => statusesFor(name).length > 0);
  const chosen    = condition && available.includes(condition) ? condition : '';
  const statuses  = chosen ? statusesFor(chosen) : [];
  const picked    = statuses.includes(status) ? status : statuses[0];
  const info      = chosen ? DENTAL_CONDITIONS[chosen] : null;
  const ready     = chosen !== '' && (info?.scope !== 'SURFACE' || surfaces.length > 0);
  const group = (label: string, kind: 'FINDING' | 'TREATMENT') => {
    const names = available.filter((name) => DENTAL_CONDITIONS[name].kind === kind);
    return names.length > 0 && (
      <NativeSelectOptGroup label={label}>{names.map((name) => <NativeSelectOption key={name} value={name}>{DENTAL_CONDITIONS[name].label}</NativeSelectOption>)}</NativeSelectOptGroup>
    );
  };

  return (
    <form className="flex flex-col gap-4 border-t pt-4" onSubmit={(event) => {
      event.preventDefault();
      if (!ready || !chosen) return;
      onSave({ condition: chosen, status: picked, surfaces: info?.scope === 'SURFACE' ? surfaces : [], note }, () => { setCondition(''); setSurfaces([]); setNote(''); });
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="dental-condition">Registrar</FieldLabel>
          <NativeSelect id="dental-condition" className="w-full" value={chosen} disabled={pending} onChange={(event) => setCondition(event.target.value as DentalCondition)}>
            <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
            {group('Hallazgos', 'FINDING')}
            {group('Tratamientos', 'TREATMENT')}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="dental-note">Nota<span className="font-normal text-muted-foreground"> (opcional)</span></FieldLabel>
          <Input id="dental-note" value={note} maxLength={300} autoComplete="off" disabled={pending} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
      {chosen && info?.kind === 'TREATMENT' && (
        <fieldset disabled={pending}>
          <legend className="mb-2 text-sm font-medium">Estado</legend>
          <div className="flex flex-wrap gap-1.5">
            {statuses.map((item) => (
              <label key={item} className={CHIP}>
                <input type="radio" name="dental-status" className="sr-only" checked={picked === item} onChange={() => setStatus(item)} />{dentalStatusLabel(chosen, item)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {info?.scope === 'SURFACE' && (
        <fieldset disabled={pending}>
          <legend className="mb-2 text-sm font-medium">Superficies</legend>
          <div className="flex flex-wrap gap-1.5">
            {TOOTH_SURFACES.map((surface) => (
              <label key={surface} className={CHIP}>
                <input type="checkbox" className="sr-only" checked={surfaces.includes(surface)}
                  onChange={(event) => setSurfaces(event.target.checked ? [...surfaces, surface] : surfaces.filter((item) => item !== surface))} />
                {[...new Set(teeth.map((tooth) => surfaceLabel(surface, tooth)))].join(' / ')}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Button type="submit" variant="outline" className="self-end" disabled={pending || !ready}>{pending ? 'Guardando…' : 'Registrar'}</Button>
    </form>
  );
}
