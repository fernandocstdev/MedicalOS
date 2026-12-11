'use client';

import { PlusIcon, XIcon } from 'lucide-react';
import { useState, useTransition } from 'react';
import type { ActionResult } from '@/components/action-form';
import { PatientPicker } from '@/components/patient-picker';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { parseMoney } from '@/lib/billing';
import type { PatientSummary } from '@/lib/patients';
import { formatPrice } from '@/lib/services';
import { createCharge } from '../actions';

interface Row { serviceId: string; description: string; unitPrice: string; quantity: string }
interface Props {
  appointmentId:    string | null;
  patient:          PatientSummary | null;
  initialServiceId: string | null;
  services:         { id: string; name: string; price: string }[];
  branches:         { id: string; name: string }[];
}

export function ChargeForm({ appointmentId, patient: initialPatient, initialServiceId, services, branches }: Props) {
  // Sin servicio en la cita, lo usual es cobrar la consulta con un precio a mano
  const emptyRow = (): Row => ({ serviceId: services[0]?.id ?? '', description: '', unitPrice: '', quantity: '1' });
  const [rows, setRows] = useState<Row[]>(() => [{ ...emptyRow(), serviceId: initialServiceId ?? '', description: initialServiceId ? '' : 'Consulta' }]);
  const [patient, setPatient]   = useState(initialPatient);
  const [branchId, setBranchId] = useState('');
  const [discount, setDiscount] = useState('');
  const [discountReason, setReason] = useState('');
  const [result, setResult]     = useState<ActionResult>({});
  const [pending, startTransition] = useTransition();

  const priceOf  = (row: Row) => (row.serviceId ? Number(services.find(({ id }) => id === row.serviceId)?.price ?? 0) : parseMoney(row.unitPrice));
  const subtotal = rows.reduce((sum, row) => sum + priceOf(row) * (Number(row.quantity) || 0), 0);
  const total    = subtotal - parseMoney(discount);
  const errorOf  = (name: string) => result.fieldErrors?.[name];
  const invalid  = (name: string) => ({ 'aria-invalid': errorOf(name) ? true : undefined, 'aria-describedby': errorOf(name) ? `${name}-error` : undefined });
  const showError = (name: string) => errorOf(name) && <FieldError id={`${name}-error`}>{errorOf(name)}</FieldError>;
  const update = (index: number, change: Partial<Row>) => { setResult({}); setRows(rows.map((row, i) => (i === index ? { ...row, ...change } : row))); };

  const submit = () => startTransition(async () => {
    if (!appointmentId && !patient) return setResult({ fieldErrors: { patientId: 'Elige un paciente' } });
    setResult(await createCharge({
      ...(appointmentId ? { appointmentId } : { patientId: patient!.id }),
      ...(branchId && { branchId }),
      items: rows.map(({ serviceId, description, unitPrice, quantity }) => (serviceId ? { serviceId, quantity } : { description, unitPrice, quantity })),
      discount, discountReason,
    }));
  });

  return (
    <form noValidate className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      {!appointmentId && (
        <Field data-invalid={errorOf('patientId') ? true : undefined}>
          <FieldLabel htmlFor="patient">Paciente</FieldLabel>
          <PatientPicker id="patient" name="patientId" value={patient} onChange={setPatient} invalid={Boolean(errorOf('patientId'))} />
          {showError('patientId')}
        </Field>
      )}
      {branches.length > 1 && (
        <Field>
          <FieldLabel htmlFor="branchId">Sucursal</FieldLabel>
          <NativeSelect id="branchId" value={branchId} onChange={(event) => setBranchId(event.target.value)} className="w-full">
            <NativeSelectOption value="">Selecciona…</NativeSelectOption>
            {branches.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
      )}

      <fieldset disabled={pending} className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">Conceptos</legend>
        {rows.map((row, index) => (
          <div key={index} className="flex flex-col gap-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <NativeSelect aria-label={`Servicio ${index + 1}`} value={row.serviceId} onChange={(event) => update(index, { serviceId: event.target.value })}
                className="w-full sm:w-auto sm:flex-1" {...invalid(`items.${index}.serviceId`)}>
                <NativeSelectOption value="">Otro concepto</NativeSelectOption>
                {services.map(({ id, name, price }) => <NativeSelectOption key={id} value={id}>{name} · {formatPrice(price)}</NativeSelectOption>)}
              </NativeSelect>
              <Input aria-label={`Cantidad ${index + 1}`} value={row.quantity} inputMode="numeric" maxLength={3} className="w-16 tabular-nums"
                onChange={(event) => update(index, { quantity: event.target.value })} {...invalid(`items.${index}.quantity`)} />
              <span className="ml-auto text-sm font-medium tabular-nums">{formatPrice(priceOf(row) * (Number(row.quantity) || 0))}</span>
              {rows.length > 1 && (
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Quitar concepto ${index + 1}`}
                  onClick={() => { setResult({}); setRows(rows.filter((_, i) => i !== index)); }}><XIcon /></Button>
              )}
            </div>
            {!row.serviceId && (
              <div className="flex flex-wrap gap-2">
                <Input aria-label={`Concepto ${index + 1}`} value={row.description} maxLength={200} placeholder="Concepto" className="basis-full sm:flex-1 sm:basis-0"
                  onChange={(event) => update(index, { description: event.target.value })} {...invalid(`items.${index}.description`)} />
                <Input aria-label={`Precio ${index + 1}`} value={row.unitPrice} inputMode="decimal" placeholder="Precio" className="w-32 tabular-nums"
                  onChange={(event) => update(index, { unitPrice: event.target.value })} {...invalid(`items.${index}.unitPrice`)} />
              </div>
            )}
            {['description', 'unitPrice', 'quantity'].map((name) => <div key={name} className="contents">{showError(`items.${index}.${name}`)}</div>)}
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="self-start" disabled={rows.length >= 30} onClick={() => setRows([...rows, emptyRow()])}>
          <PlusIcon /> Agregar concepto
        </Button>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={errorOf('discount') ? true : undefined}>
          <FieldLabel htmlFor="discount"><span>Descuento <span className="font-normal text-muted-foreground">(opcional)</span></span></FieldLabel>
          <Input id="discount" value={discount} inputMode="decimal" placeholder="0.00" className="tabular-nums" disabled={pending}
            onChange={(event) => setDiscount(event.target.value)} {...invalid('discount')} />
          {showError('discount')}
        </Field>
        {parseMoney(discount) > 0 && (
          <Field data-invalid={errorOf('discountReason') ? true : undefined}>
            <FieldLabel htmlFor="discountReason">Motivo del descuento</FieldLabel>
            <Input id="discountReason" value={discountReason} maxLength={300} disabled={pending} onChange={(event) => setReason(event.target.value)} {...invalid('discountReason')} />
            {showError('discountReason')}
          </Field>
        )}
      </div>

      {result.error && <Alert variant="destructive"><AlertDescription>{result.error}</AlertDescription></Alert>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p className="text-lg font-semibold tabular-nums">Total {formatPrice(total)}</p>
        <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Continuar al pago'}</Button>
      </div>
    </form>
  );
}
