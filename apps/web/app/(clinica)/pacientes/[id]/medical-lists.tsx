'use client';

import { XIcon } from 'lucide-react';
import { useActionState, useState, useTransition, type ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  ALLERGY_CATEGORY_LABELS, ALLERGY_SEVERITY_LABELS, STATUS_TEXT,
  type Allergy, type AllergyCategory, type AllergySeverity, type Medication,
} from '@/lib/medical-record';
import type { RecordStatus } from '@/lib/patients';
import { addAllergy, addMedication, removeItem, setDenied, type MedicalFormState } from './medical-actions';

type Kind = 'allergies' | 'medications';

interface ListProps<T> {
  patientId: string;
  kind:      Kind;
  title:     string;
  status:    RecordStatus;
  items:     T[];
  render:    (item: T) => { primary: ReactNode; secondary?: ReactNode };
  label:     (item: T) => string;
  denyLabel: string;
  form:      ReactNode;
}

/** Lista con su estado ("niega", "no se ha preguntado"), botón para quitar y formulario para agregar. */
function RecordList<T extends { id: string }>({ patientId, kind, title, status, items, render, label, denyLabel, form }: ListProps<T>) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const run = (task: () => Promise<string | null>) => startTransition(async () => setMessage(await task()));
  const denyField = kind === 'allergies' ? 'noKnownAllergies' : 'noCurrentMedications';

  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-4">
        {message && <Alert variant="destructive"><AlertDescription>{message}</AlertDescription></Alert>}
        {items.length > 0 ? (
          <ul className="flex flex-col divide-y rounded-lg border">
            {items.map((item) => {
              const { primary, secondary } = render(item);
              return (
                <li key={item.id} className="flex items-start justify-between gap-2 px-3 py-2 text-sm">
                  <div>
                    <p className="font-medium">{primary}</p>
                    {secondary && <p className="text-muted-foreground">{secondary}</p>}
                  </div>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={pending} aria-label={`Quitar ${label(item)}`}
                    onClick={() => run(() => removeItem(patientId, kind, item.id))}>
                    <XIcon />
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <Field orientation="horizontal">
            <Checkbox id={denyField} checked={status === 'NONE'} disabled={pending}
              onCheckedChange={(checked) => run(() => setDenied(patientId, denyField, checked === true))} />
            <FieldLabel htmlFor={denyField} className="font-normal">
              {denyLabel}
              {status === 'UNKNOWN' && <span className="text-muted-foreground"> · {STATUS_TEXT[kind].UNKNOWN}</span>}
            </FieldLabel>
          </Field>
        )}
        {form}
      </CardContent>
    </Card>
  );
}

function useAddForm(action: (prev: MedicalFormState, formData: FormData) => Promise<MedicalFormState>) {
  const [state, formAction, pending] = useActionState(action, {});
  const error = (name: string) => state.fieldErrors?.[name];
  const control = (name: string) => ({
    id: name, name, defaultValue: state.values?.[name] ?? '',
    'aria-invalid': error(name) ? true : undefined,
    'aria-describedby': error(name) ? `${name}-error` : undefined,
  });
  const field = (name: string, label: string, input: ReactNode, className?: string) => (
    <Field data-invalid={error(name) ? true : undefined} className={className}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      {input}
      {error(name) && <FieldError id={`${name}-error`}>{error(name)}</FieldError>}
    </Field>
  );
  // key: vacía el formulario al agregar y lo remonta con lo capturado si hubo error
  const key = state.added ?? JSON.stringify(state.values ?? {});
  return { state, formAction, pending, control, field, key };
}

export function AllergiesCard({ patientId, status, allergies }: { patientId: string; status: RecordStatus; allergies: Allergy[] }) {
  const { state, formAction, pending, control, field, key } = useAddForm(addAllergy.bind(null, patientId));
  return (
    <RecordList
      patientId={patientId} kind="allergies" title="Alergias" status={status} items={allergies}
      denyLabel="Niega alergias"
      label={(allergy) => allergy.substance}
      render={(allergy) => ({
        primary: <>{allergy.substance}{allergy.severity && <span className={allergy.severity === 'SEVERE' ? 'ml-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground' : 'font-normal text-muted-foreground'}>{allergy.severity !== 'SEVERE' && ' · '}{ALLERGY_SEVERITY_LABELS[allergy.severity]}</span>}</>,
        secondary: [ALLERGY_CATEGORY_LABELS[allergy.category], allergy.reaction].filter(Boolean).join(' · '),
      })}
      form={
        <form action={formAction} key={key} noValidate className="flex flex-col gap-3 border-t pt-4">
          {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            {field('substance', 'Alérgico a', <Input {...control('substance')} maxLength={200} placeholder="Penicilina, nuez…" />)}
            {field('category', 'Tipo', (
              <NativeSelect {...control('category')} className="w-full">
                <NativeSelectOption value="" disabled>Selecciona…</NativeSelectOption>
                {(Object.keys(ALLERGY_CATEGORY_LABELS) as AllergyCategory[]).map((value) => (
                  <NativeSelectOption key={value} value={value}>{ALLERGY_CATEGORY_LABELS[value]}</NativeSelectOption>
                ))}
              </NativeSelect>
            ))}
            {field('reaction', 'Reacción', <Input {...control('reaction')} maxLength={300} placeholder="Opcional" />)}
            {field('severity', 'Gravedad', (
              <NativeSelect {...control('severity')} className="w-full">
                <NativeSelectOption value="">Sin especificar</NativeSelectOption>
                {(Object.keys(ALLERGY_SEVERITY_LABELS) as AllergySeverity[]).map((value) => (
                  <NativeSelectOption key={value} value={value}>{ALLERGY_SEVERITY_LABELS[value]}</NativeSelectOption>
                ))}
              </NativeSelect>
            ))}
          </div>
          <Button type="submit" variant="outline" className="self-end" disabled={pending}>
            {pending ? 'Agregando…' : 'Agregar alergia'}
          </Button>
        </form>
      }
    />
  );
}

export function MedicationsCard({ patientId, status, medications }: { patientId: string; status: RecordStatus; medications: Medication[] }) {
  const { state, formAction, pending, control, field, key } = useAddForm(addMedication.bind(null, patientId));
  return (
    <RecordList
      patientId={patientId} kind="medications" title="Medicamentos actuales" status={status} items={medications}
      denyLabel="No toma medicamentos"
      label={(medication) => medication.name}
      render={(medication) => ({ primary: medication.name, secondary: medication.dosage })}
      form={
        <form action={formAction} key={key} noValidate className="flex flex-col gap-3 border-t pt-4">
          {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            {field('name', 'Medicamento', <Input {...control('name')} maxLength={200} placeholder="Metformina…" />)}
            {field('dosage', 'Dosis e indicación', <Input {...control('dosage')} maxLength={200} placeholder="850 mg cada 12 h" />)}
          </div>
          <Button type="submit" variant="outline" className="self-end" disabled={pending}>
            {pending ? 'Agregando…' : 'Agregar medicamento'}
          </Button>
        </form>
      }
    />
  );
}
