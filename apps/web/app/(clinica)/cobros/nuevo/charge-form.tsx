'use client';

import { PlusIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { ActionResult } from '@/components/action-form';
import { ContextLayout } from '@/components/context-layout';
import { PatientCard, PatientPicker } from '@/components/patient-picker';
import { Section } from '@/components/section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { parseMoney } from '@/lib/billing';
import type { PatientRef } from '@/lib/patients';
import { formatPrice } from '@/lib/services';
import { AccountLine } from '../account-line';
import { createCharge } from '../actions';

interface Row { serviceId: string; description: string; unitPrice: string; quantity: string }
interface Props {
  appointmentId:    string | null;
  /** De quien es; el de la cita no se puede cambiar */
  patient:          PatientRef | null;
  initialServiceId: string | null;
  services:         { id: string; name: string; price: string }[];
  branches:         { id: string; name: string }[];
  cancelHref:       string;
}

export function ChargeForm({ appointmentId, patient: initialPatient, initialServiceId, services, branches, cancelHref }: Props) {
  // Sin servicio en la cita, lo usual es cobrar la consulta con un precio a mano
  const emptyRow = (): Row => ({ serviceId: services[0]?.id ?? '', description: '', unitPrice: '', quantity: '1' });
  const [rows, setRows] = useState<Row[]>(() => [{ ...emptyRow(), serviceId: initialServiceId ?? '', description: initialServiceId ? '' : 'Consulta' }]);
  const [patient, setPatient]   = useState(initialPatient);
  const [branchId, setBranchId] = useState('');
  const [discount, setDiscount] = useState('');
  const [discountReason, setReason] = useState('');
  const [result, setResult]     = useState<ActionResult>({});
  const [pending, startTransition] = useTransition();

  const form = useRef<HTMLFormElement>(null);
  // Al responder con errores, al primero; mientras guarda, los campos están desactivados y no lo reciben
  useEffect(() => { if (!pending && result.fieldErrors) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(); }, [result, pending]);

  const priceOf  = (row: Row) => (row.serviceId ? Number(services.find(({ id }) => id === row.serviceId)?.price ?? 0) : parseMoney(row.unitPrice));
  const subtotal = rows.reduce((sum, row) => sum + priceOf(row) * (Number(row.quantity) || 0), 0);
  const total    = Math.max(0, subtotal - parseMoney(discount));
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

  const nameOf = (row: Row) => (row.serviceId ? services.find(({ id }) => id === row.serviceId)?.name : row.description.trim()) || 'Sin concepto';
  const off    = parseMoney(discount);

  const summary = (
    <>
      <Section title="Resumen">
        <dl>
          {rows.map((row, index) => (
            <AccountLine key={index} label={nameOf(row)} note={Number(row.quantity) > 1 && `${row.quantity} × ${formatPrice(priceOf(row))}`} amount={formatPrice(priceOf(row) * (Number(row.quantity) || 0))} />
          ))}
          {off > 0 && <AccountLine label="Descuento" note={discountReason} amount={`−${formatPrice(off)}`} />}
          <AccountLine label="Total" amount={formatPrice(total)} strong />
        </dl>
      </Section>
      {result.error && <Alert variant="destructive"><AlertDescription>{result.error}</AlertDescription></Alert>}
      <div className="flex flex-col gap-2">
        <Button type="submit" size="lg" disabled={pending}>{pending ? 'Guardando…' : 'Continuar al pago'}</Button>
        <Button asChild variant="outline" size="lg"><Link href={cancelHref}>Cancelar</Link></Button>
      </div>
    </>
  );

  return (
    <form ref={form} noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <ContextLayout asideLabel="Resumen del cobro" aside={summary} identity={<h1 className="text-xl font-semibold tracking-[-0.02em]">Nuevo cobro</h1>}>
        <div className="flex max-w-170 flex-col gap-7 max-md:pt-5">
          <div className="flex flex-col gap-5.5">
            {appointmentId ? patient && <PatientCard patient={patient} /> : (
              <Field data-invalid={errorOf('patientId') ? true : undefined}>
                <FieldLabel htmlFor="patient" className={patient ? 'sr-only' : undefined}>Paciente</FieldLabel>
                <PatientPicker id="patient" name="patientId" value={patient} onChange={(next) => { setResult({}); setPatient(next); }} invalid={Boolean(errorOf('patientId'))} large />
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
          </div>

          <fieldset disabled={pending} className="min-w-0">
            <legend className="mb-2 font-semibold">Conceptos</legend>
            <ul className="divide-y border-y">
              {rows.map((row, index) => (
                <li key={index} className="flex flex-col gap-2 py-3">
                  <div className="flex items-center gap-2">
                    <NativeSelect aria-label={`Servicio ${index + 1}`} value={row.serviceId} onChange={(event) => update(index, { serviceId: event.target.value })}
                      className="min-w-0 flex-1" {...invalid(`items.${index}.serviceId`)}>
                      <NativeSelectOption value="">Otro concepto</NativeSelectOption>
                      {services.map(({ id, name, price }) => <NativeSelectOption key={id} value={id}>{name}, {formatPrice(price)}</NativeSelectOption>)}
                    </NativeSelect>
                    <Input aria-label={`Cantidad ${index + 1}`} title="Cantidad" value={row.quantity} inputMode="numeric" maxLength={3} className="w-14 text-center tabular-nums"
                      onChange={(event) => update(index, { quantity: event.target.value })} {...invalid(`items.${index}.quantity`)} />
                    {rows.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" aria-label={`Quitar concepto ${index + 1}`}
                        onClick={() => { setResult({}); setRows(rows.filter((_, i) => i !== index)); }}><XIcon strokeWidth={1.75} /></Button>
                    )}
                  </div>
                  {!row.serviceId && (
                    <div className="flex gap-2">
                      <Input aria-label={`Concepto ${index + 1}`} value={row.description} maxLength={200} placeholder="Concepto" className="min-w-0 flex-1"
                        onChange={(event) => update(index, { description: event.target.value })} {...invalid(`items.${index}.description`)} />
                      <Input aria-label={`Precio ${index + 1}`} value={row.unitPrice} inputMode="decimal" placeholder="Precio" className="w-28 tabular-nums"
                        onChange={(event) => update(index, { unitPrice: event.target.value })} {...invalid(`items.${index}.unitPrice`)} />
                    </div>
                  )}
                  {['description', 'unitPrice', 'quantity'].map((name) => <div key={name} className="contents">{showError(`items.${index}.${name}`)}</div>)}
                </li>
              ))}
            </ul>
            <Button type="button" variant="ghost" size="sm" className="mt-2 -ml-2.5" disabled={rows.length >= 30} onClick={() => setRows([...rows, emptyRow()])}>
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
            {off > 0 && (
              <Field data-invalid={errorOf('discountReason') ? true : undefined}>
                <FieldLabel htmlFor="discountReason">Motivo del descuento</FieldLabel>
                <Input id="discountReason" value={discountReason} maxLength={300} disabled={pending} onChange={(event) => setReason(event.target.value)} {...invalid('discountReason')} />
                {showError('discountReason')}
              </Field>
            )}
          </div>
        </div>
      </ContextLayout>
    </form>
  );
}
