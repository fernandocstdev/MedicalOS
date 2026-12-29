'use client';

import { ListFilterIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Popover } from 'radix-ui';
import { useState, type FormEvent } from 'react';
import { AUDIT_KIND_LABELS, AUDIT_KINDS } from '@medicalos/types';
import { PatientPicker } from '@/components/patient-picker';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { PatientRef } from '@/lib/patients';

export type AuditFilterValues = Record<'userId' | 'patientId' | 'kind' | 'from' | 'to', string>;

interface Props {
  filters: AuditFilterValues;
  /** Cuántos se están aplicando */
  applied: number;
  staff:   { id: string; name: string }[];
  patient: PatientRef | null;
}

/** Filtros de la bitácora. Viajan en la URL, solo los que se llenaron. */
export function AuditFilters({ filters, applied, staff, patient }: Props) {
  const router = useRouter();
  const [open, setOpen]     = useState(false);
  const [chosen, setChosen] = useState(patient);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = [...new FormData(event.currentTarget)].filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '');
    setOpen(false);
    router.push(values.length > 0 ? `/configuracion/bitacora?${new URLSearchParams(values)}` : '/configuracion/bitacora');
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button type="button" variant="ghost" size="lg" className="bg-muted/60 px-3 dark:bg-muted">
          <ListFilterIcon strokeWidth={1.75} /> Filtros
          {applied > 0 && <span className="rounded-md bg-secondary px-1.5 text-xs leading-5 text-accent-foreground tabular-nums">{applied}</span>}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8} collisionPadding={12} aria-label="Filtros"
          className="z-50 max-h-(--radix-popover-content-available-height) w-88 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl border bg-popover p-4 text-popover-foreground shadow-sm outline-none">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Field>
              <FieldLabel htmlFor="userId">Quién lo hizo</FieldLabel>
              <NativeSelect id="userId" name="userId" defaultValue={filters.userId} className="w-full">
                <NativeSelectOption value="">Todo el equipo</NativeSelectOption>
                {staff.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="patient">Paciente</FieldLabel>
              <PatientPicker id="patient" name="patientId" value={chosen} onChange={setChosen} />
            </Field>
            <Field>
              <FieldLabel htmlFor="kind">Qué hizo</FieldLabel>
              <NativeSelect id="kind" name="kind" defaultValue={filters.kind} className="w-full">
                <NativeSelectOption value="">Todo</NativeSelectOption>
                {AUDIT_KINDS.map((kind) => <NativeSelectOption key={kind} value={kind}>{AUDIT_KIND_LABELS[kind]}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field><FieldLabel htmlFor="from">Desde</FieldLabel><Input id="from" name="from" type="date" defaultValue={filters.from} /></Field>
              <Field><FieldLabel htmlFor="to">Hasta</FieldLabel><Input id="to" name="to" type="date" defaultValue={filters.to} /></Field>
            </div>
            <Button type="submit" className="self-end">Aplicar filtros</Button>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
