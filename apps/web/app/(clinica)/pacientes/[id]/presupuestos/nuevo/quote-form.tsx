'use client';

import { PlusIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import type { DentalCondition } from '@medicalos/types';
import type { ActionResult } from '@/components/action-form';
import { ContextLayout } from '@/components/context-layout';
import { Section } from '@/components/section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { parseMoney } from '@/lib/billing';
import { formatFolio } from '@/lib/documents';
import type { QuoteOptions } from '@/lib/quotes';
import { formatPrice } from '@/lib/services';
import { AccountLine } from '../../../../cobros/account-line';
import { createQuote } from '../../../../presupuestos/actions';

interface Row {
  key:         number;
  /** Tratamiento del odontograma; `null` en un concepto agregado a mano */
  planned:     { entryIds: string[]; condition: DentalCondition; text: string; quotedIn: number | null } | null;
  included:    boolean;
  serviceId:   string;
  description: string;
  unitPrice:   string;
  quantity:    string;
}

interface Props {
  patientId:     string;
  patientName:   string;
  planned:       QuoteOptions['planned'];
  providers:     { id: string; name: string }[];
  /** Quien lo hace, si es dentista */
  ownProviderId: string | null;
  services:      { id: string; name: string; price: string }[];
  branches:      { id: string; name: string }[];
  canDiscount:   boolean;
  validity:      { initial: string; min: string; max: string };
  cancelHref:    string;
}

const EMPTY = { included: true, serviceId: '', description: '', unitPrice: '', quantity: '1' };

export function QuoteForm({ patientId, patientName, planned, providers, ownProviderId, services, branches, canDiscount, validity, cancelHref }: Props) {
  // Lo que ya está en otro presupuesto no se vuelve a incluir solo
  const [rows, setRows] = useState<Row[]>(() => (planned.length > 0
    ? planned.map((item, key) => ({ ...EMPTY, key, planned: item, included: item.quotedIn === null }))
    : [{ ...EMPTY, key: 0, planned: null }]));
  const [providerId, setProviderId] = useState(ownProviderId ?? (providers.length === 1 ? providers[0].id : ''));
  const [branchId, setBranchId]     = useState('');
  const [validUntil, setValidUntil] = useState(validity.initial);
  const [notes, setNotes]           = useState('');
  const [discount, setDiscount]     = useState('');
  const [discountReason, setReason] = useState('');
  const [result, setResult]         = useState<ActionResult>({});
  const [pending, startTransition]  = useTransition();
  const formId = useId();

  const form = useRef<HTMLFormElement>(null);
  // Al responder con errores, al primero; mientras guarda, los campos están desactivados y no lo reciben
  useEffect(() => { if (!pending && result.fieldErrors) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(); }, [result, pending]);

  const included = rows.filter((row) => row.included);
  const amountOf = (row: Row) => parseMoney(row.unitPrice) * (row.planned ? 1 : Number(row.quantity) || 0);
  const subtotal = included.reduce((sum, row) => sum + amountOf(row), 0);
  const off      = parseMoney(discount);
  const total    = Math.max(0, subtotal - off);

  const edit = (next: Row[]) => { setResult({}); setRows(next); };
  const update = (key: number, change: Partial<Row>) => edit(rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
  /** Pone el precio del catálogo. Lo mismo en otra pieza, si aún está vacío, suele costar igual. */
  const pickService = (picked: Row, serviceId: string) => {
    const change = { serviceId, unitPrice: services.find(({ id }) => id === serviceId)?.price ?? picked.unitPrice };
    edit(rows.map((row) => {
      const same = serviceId !== '' && row.planned !== null && row.planned.condition === picked.planned?.condition && !row.serviceId && !row.unitPrice;
      return row.key === picked.key || same ? { ...row, ...change } : row;
    }));
  };

  const errorOf   = (name: string) => result.fieldErrors?.[name];
  const invalid   = (name: string) => ({ 'aria-invalid': errorOf(name) ? true : undefined, 'aria-describedby': errorOf(name) ? `${formId}-${name}-error` : undefined });
  const showError = (name: string) => errorOf(name) && <FieldError id={`${formId}-${name}-error`}>{errorOf(name)}</FieldError>;

  const submit = () => startTransition(async () => {
    if (included.length === 0) return setResult({ error: 'Incluye al menos un tratamiento.' });
    const fieldErrors: Record<string, string> = {
      ...(!providerId && { providerId: 'Elige el dentista' }),
      ...(branches.length > 1 && !branchId && { branchId: 'Elige la sucursal' }),
    };
    if (Object.keys(fieldErrors).length > 0) return setResult({ fieldErrors, error: 'Revisa los campos marcados.' });
    setResult(await createQuote(patientId, {
      providerId, ...(branchId && { branchId }),
      items: included.map((row) => ({
        ...(row.serviceId ? { serviceId: row.serviceId } : row.planned ? {} : { description: row.description }),
        entryIds: row.planned?.entryIds ?? [], unitPrice: row.unitPrice, quantity: row.planned ? '1' : row.quantity,
      })),
      discount, discountReason, validUntil, notes,
    }));
  });

  const serviceName = (row: Row) => services.find(({ id }) => id === row.serviceId)?.name;
  const nameOf = (row: Row) => row.planned?.text ?? serviceName(row) ?? (row.description.trim() || 'Sin concepto');

  const serviceSelect = (row: Row, label: string, none: string, path: string) => (
    <NativeSelect aria-label={`Servicio: ${label}`} value={row.serviceId} className="min-w-0 flex-[1_1_11rem]"
      onChange={(event) => pickService(row, event.target.value)} {...invalid(`${path}.serviceId`)}>
      <NativeSelectOption value="">{none}</NativeSelectOption>
      {services.map(({ id, name, price }) => <NativeSelectOption key={id} value={id}>{name} · {formatPrice(price)}</NativeSelectOption>)}
    </NativeSelect>
  );
  const priceInput = (row: Row, label: string, path: string) => (
    <Input aria-label={`Precio: ${label}`} value={row.unitPrice} inputMode="decimal" placeholder="Precio" className="w-24 shrink-0 text-right tabular-nums"
      onChange={(event) => update(row.key, { unitPrice: event.target.value })} {...invalid(`${path}.unitPrice`)} />
  );

  const summary = (
    <>
      <Section title="Resumen" action={<span className="text-xs text-muted-foreground tabular-nums">{included.length} {included.length === 1 ? 'concepto' : 'conceptos'}</span>}>
        {included.length === 0 ? <p className="text-muted-foreground">Incluye al menos un tratamiento.</p> : (
          <dl>
            {included.map((row) => (
              <AccountLine key={row.key} label={nameOf(row)} note={!row.planned && Number(row.quantity) > 1 && `${row.quantity} × ${formatPrice(parseMoney(row.unitPrice))}`} amount={formatPrice(amountOf(row))} />
            ))}
          </dl>
        )}
      </Section>
      <div className="flex flex-col gap-3 rounded-xl bg-muted px-4 pt-2 pb-4">
        <dl>
          {off > 0 && (
            <>
              <AccountLine label="Subtotal" amount={formatPrice(subtotal)} />
              <AccountLine label="Descuento" amount={`−${formatPrice(off)}`} />
            </>
          )}
          <div className="flex min-h-10 items-center justify-between gap-4 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatPrice(total)}</dd></div>
        </dl>
        {result.error && <Alert variant="destructive"><AlertDescription>{result.error}</AlertDescription></Alert>}
        <div className="flex flex-col gap-2">
          <Button type="submit" size="lg" disabled={pending}>{pending ? 'Guardando…' : 'Crear presupuesto'}</Button>
          <Button asChild variant="outline" size="lg"><Link href={cancelHref}>Cancelar</Link></Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Ya creado no se edita; si algo cambia, se hace otro.</p>
    </>
  );

  const identity = (
    <>
      <h1 className="text-xl font-semibold tracking-[-0.02em]">Nuevo presupuesto</h1>
      <p className="wrap-anywhere text-muted-foreground">{patientName}</p>
    </>
  );

  return (
    <form ref={form} noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <ContextLayout asideLabel="Resumen del presupuesto" aside={summary} identity={identity}>
        <div className="flex max-w-220 flex-col gap-8 max-md:pt-6">
          <fieldset disabled={pending} className="min-w-0">
            <legend className="font-semibold">Tratamientos</legend>
            <p className="mb-2.5 text-xs text-muted-foreground">
              {planned.length > 0 ? 'Los que están por hacer en el odontograma. Incluye los que quieras cotizar.' : 'El odontograma no tiene tratamientos por hacer. Puedes escribir aquí los conceptos.'}
            </p>
            {rows.length > 0 && (
              <ul className="divide-y border-y">
                {rows.map((row) => {
                  const path  = `items.${included.indexOf(row)}`;
                  const label = row.planned?.text ?? `concepto ${rows.filter((other) => !other.planned).indexOf(row) + 1}`;
                  return (
                    <li key={row.key} className="flex flex-col gap-2 py-3">
                      <div className="grid items-center gap-x-3.5 gap-y-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
                        {row.planned ? (
                          <label className="flex min-h-9 items-center gap-2.5">
                            <Checkbox checked={row.included} onCheckedChange={(checked) => update(row.key, { included: checked === true })} />
                            <span className="min-w-0 wrap-anywhere">
                              <span className={row.included ? 'font-medium' : 'text-muted-foreground'}>{row.planned.text}</span>
                              {row.planned.quotedIn !== null && <span className="block text-xs text-muted-foreground">Ya está en el presupuesto {formatFolio(row.planned.quotedIn)}.</span>}
                            </span>
                          </label>
                        ) : row.serviceId ? <p className="font-medium wrap-anywhere">{serviceName(row)}</p> : (
                          <Input aria-label={`Descripción: ${label}`} value={row.description} maxLength={200} placeholder="Concepto"
                            onChange={(event) => update(row.key, { description: event.target.value })} {...invalid(`${path}.description`)} />
                        )}
                        {row.included && (
                          <div className="flex flex-wrap items-center gap-2">
                            {serviceSelect(row, label, row.planned ? 'Sin servicio del catálogo' : 'Otro concepto', path)}
                            {row.planned ? priceInput(row, label, path) : (
                              <span className="flex items-center gap-2">
                                <Input aria-label={`Cantidad: ${label}`} title="Cantidad" value={row.quantity} inputMode="numeric" maxLength={3} className="w-14 text-center tabular-nums"
                                  onChange={(event) => update(row.key, { quantity: event.target.value })} {...invalid(`${path}.quantity`)} />
                                {priceInput(row, label, path)}
                                <Button type="button" variant="ghost" size="icon" aria-label={`Quitar ${label}`} onClick={() => edit(rows.filter((other) => other !== row))}><XIcon strokeWidth={1.75} /></Button>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      {row.included && ['serviceId', 'description', 'quantity', 'unitPrice'].map((name) => <div key={name} className="contents">{showError(`${path}.${name}`)}</div>)}
                    </li>
                  );
                })}
              </ul>
            )}
            <Button type="button" variant="outline" className="mt-3" disabled={rows.length >= 60}
              onClick={() => edit([...rows, { ...EMPTY, key: Math.max(-1, ...rows.map(({ key }) => key)) + 1, planned: null }])}>
              <PlusIcon /> Agregar concepto
            </Button>
          </fieldset>

          <fieldset disabled={pending} className="min-w-0">
            <legend className="mb-3 font-semibold">Condiciones</legend>
            <div className="grid gap-x-3.5 gap-y-4 sm:grid-cols-3">
              {!ownProviderId && providers.length > 1 && (
                <Field data-invalid={errorOf('providerId') ? true : undefined}>
                  <FieldLabel htmlFor="providerId">Dentista</FieldLabel>
                  <NativeSelect id="providerId" value={providerId} className="w-full" onChange={(event) => { setResult({}); setProviderId(event.target.value); }} {...invalid('providerId')}>
                    <NativeSelectOption value="">Selecciona…</NativeSelectOption>
                    {providers.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
                  </NativeSelect>
                  {showError('providerId')}
                </Field>
              )}
              {branches.length > 1 && (
                <Field data-invalid={errorOf('branchId') ? true : undefined}>
                  <FieldLabel htmlFor="branchId">Sucursal</FieldLabel>
                  <NativeSelect id="branchId" value={branchId} className="w-full" onChange={(event) => { setResult({}); setBranchId(event.target.value); }} {...invalid('branchId')}>
                    <NativeSelectOption value="">Selecciona…</NativeSelectOption>
                    {branches.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
                  </NativeSelect>
                  {showError('branchId')}
                </Field>
              )}
              <Field data-invalid={errorOf('validUntil') ? true : undefined}>
                <FieldLabel htmlFor="validUntil">Vigente hasta</FieldLabel>
                <Input id="validUntil" type="date" value={validUntil} min={validity.min} max={validity.max} onChange={(event) => setValidUntil(event.target.value)} {...invalid('validUntil')} />
                {showError('validUntil')}
              </Field>
              {canDiscount && (
                <Field data-invalid={errorOf('discount') ? true : undefined}>
                  <FieldLabel htmlFor="discount">Descuento (opcional)</FieldLabel>
                  <Input id="discount" value={discount} inputMode="decimal" placeholder="0.00" className="tabular-nums" onChange={(event) => setDiscount(event.target.value)} {...invalid('discount')} />
                  {showError('discount')}
                </Field>
              )}
              {off > 0 && (
                <Field data-invalid={errorOf('discountReason') ? true : undefined} className="sm:col-span-2">
                  <FieldLabel htmlFor="discountReason">Motivo del descuento</FieldLabel>
                  <Input id="discountReason" value={discountReason} maxLength={300} onChange={(event) => setReason(event.target.value)} {...invalid('discountReason')} />
                  {showError('discountReason') || <FieldDescription>No se imprime.</FieldDescription>}
                </Field>
              )}
              <Field data-invalid={errorOf('notes') ? true : undefined} className="sm:col-span-3">
                <FieldLabel htmlFor="notes">Notas para el paciente (opcional)</FieldLabel>
                <Textarea id="notes" value={notes} maxLength={1000} rows={3} placeholder="Formas de pago, número de citas, qué no incluye…" onChange={(event) => setNotes(event.target.value)} {...invalid('notes')} />
                {showError('notes')}
              </Field>
            </div>
          </fieldset>
        </div>
      </ContextLayout>
    </form>
  );
}
