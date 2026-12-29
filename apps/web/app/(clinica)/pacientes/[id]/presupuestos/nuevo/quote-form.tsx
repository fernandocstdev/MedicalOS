'use client';

import { PlusIcon, XIcon } from 'lucide-react';
import { useId, useState, useTransition } from 'react';
import type { DentalCondition } from '@medicalos/types';
import type { ActionResult } from '@/components/action-form';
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
  planned:       QuoteOptions['planned'];
  providers:     { id: string; name: string }[];
  /** Quien lo hace, si es dentista */
  ownProviderId: string | null;
  services:      { id: string; name: string; price: string }[];
  branches:      { id: string; name: string }[];
  canDiscount:   boolean;
  validity:      { initial: string; min: string; max: string };
}

const EMPTY = { included: true, serviceId: '', description: '', unitPrice: '', quantity: '1' };

export function QuoteForm({ patientId, planned, providers, ownProviderId, services, branches, canDiscount, validity }: Props) {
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

  const included = rows.filter((row) => row.included);
  const amountOf = (row: Row) => parseMoney(row.unitPrice) * (row.planned ? 1 : Number(row.quantity) || 0);
  const subtotal = included.reduce((sum, row) => sum + amountOf(row), 0);
  const total    = subtotal - parseMoney(discount);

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

  const serviceSelect = (row: Row, label: string, none: string, path: string) => (
    <NativeSelect aria-label={`Servicio: ${label}`} value={row.serviceId} disabled={!row.included} className="w-full sm:w-auto sm:flex-1"
      onChange={(event) => pickService(row, event.target.value)} {...invalid(`${path}.serviceId`)}>
      <NativeSelectOption value="">{none}</NativeSelectOption>
      {services.map(({ id, name, price }) => <NativeSelectOption key={id} value={id}>{name} · {formatPrice(price)}</NativeSelectOption>)}
    </NativeSelect>
  );
  const priceInput = (row: Row, label: string, path: string) => (
    <Input aria-label={`Precio: ${label}`} value={row.unitPrice} disabled={!row.included} inputMode="decimal" placeholder="Precio" className="w-32 tabular-nums"
      onChange={(event) => update(row.key, { unitPrice: event.target.value })} {...invalid(`${path}.unitPrice`)} />
  );

  return (
    <form noValidate className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <fieldset disabled={pending} className="flex min-w-0 flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">Tratamientos</legend>
        {planned.length === 0 && (
          <p className="text-sm text-muted-foreground">El odontograma no tiene tratamientos por hacer. Puedes escribir aquí los conceptos.</p>
        )}
        {rows.map((row) => {
          const path  = `items.${included.indexOf(row)}`;
          const label = row.planned?.text ?? `concepto ${rows.filter((other) => !other.planned).indexOf(row) + 1}`;
          return (
            <div key={row.key} className="flex flex-col gap-2 rounded-lg border p-3">
              {row.planned ? (
                <>
                  <label className="flex min-h-8 items-center gap-2 text-sm font-medium">
                    <Checkbox checked={row.included} onCheckedChange={(checked) => update(row.key, { included: checked === true })} />
                    <span className={row.included ? 'wrap-anywhere' : 'font-normal text-muted-foreground wrap-anywhere'}>{row.planned.text}</span>
                  </label>
                  {row.planned.quotedIn !== null && <p className="text-xs text-muted-foreground">Ya está en el presupuesto {formatFolio(row.planned.quotedIn)}.</p>}
                  {row.included && <div className="flex flex-wrap gap-2">{serviceSelect(row, label, 'Sin servicio del catálogo', path)}{priceInput(row, label, path)}</div>}
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    {serviceSelect(row, label, 'Otro concepto', path)}
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Quitar ${label}`} onClick={() => edit(rows.filter((other) => other !== row))}><XIcon /></Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!row.serviceId && (
                      <Input aria-label={`Descripción: ${label}`} value={row.description} maxLength={200} placeholder="Concepto" className="basis-full sm:flex-1 sm:basis-0"
                        onChange={(event) => update(row.key, { description: event.target.value })} {...invalid(`${path}.description`)} />
                    )}
                    <Input aria-label={`Cantidad: ${label}`} value={row.quantity} inputMode="numeric" maxLength={3} className="w-16 tabular-nums"
                      onChange={(event) => update(row.key, { quantity: event.target.value })} {...invalid(`${path}.quantity`)} />
                    {priceInput(row, label, path)}
                  </div>
                </>
              )}
              {row.included && ['serviceId', 'description', 'quantity', 'unitPrice'].map((name) => <div key={name} className="contents">{showError(`${path}.${name}`)}</div>)}
            </div>
          );
        })}
        <Button type="button" variant="outline" size="sm" className="self-start" disabled={rows.length >= 60}
          onClick={() => edit([...rows, { ...EMPTY, key: Math.max(-1, ...rows.map(({ key }) => key)) + 1, planned: null }])}>
          <PlusIcon /> Agregar concepto
        </Button>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        {!ownProviderId && providers.length > 1 && (
          <Field data-invalid={errorOf('providerId') ? true : undefined}>
            <FieldLabel htmlFor="providerId">Dentista</FieldLabel>
            <NativeSelect id="providerId" value={providerId} disabled={pending} className="w-full" onChange={(event) => { setResult({}); setProviderId(event.target.value); }} {...invalid('providerId')}>
              <NativeSelectOption value="">Selecciona…</NativeSelectOption>
              {providers.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
            </NativeSelect>
            {showError('providerId')}
          </Field>
        )}
        {branches.length > 1 && (
          <Field data-invalid={errorOf('branchId') ? true : undefined}>
            <FieldLabel htmlFor="branchId">Sucursal</FieldLabel>
            <NativeSelect id="branchId" value={branchId} disabled={pending} className="w-full" onChange={(event) => { setResult({}); setBranchId(event.target.value); }} {...invalid('branchId')}>
              <NativeSelectOption value="">Selecciona…</NativeSelectOption>
              {branches.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
            </NativeSelect>
            {showError('branchId')}
          </Field>
        )}
        <Field data-invalid={errorOf('validUntil') ? true : undefined}>
          <FieldLabel htmlFor="validUntil">Vigente hasta</FieldLabel>
          <Input id="validUntil" type="date" value={validUntil} min={validity.min} max={validity.max} disabled={pending} onChange={(event) => setValidUntil(event.target.value)} {...invalid('validUntil')} />
          {showError('validUntil')}
        </Field>
        {canDiscount && (
          <Field data-invalid={errorOf('discount') ? true : undefined}>
            <FieldLabel htmlFor="discount"><span>Descuento <span className="font-normal text-muted-foreground">(opcional)</span></span></FieldLabel>
            <Input id="discount" value={discount} inputMode="decimal" placeholder="0.00" className="tabular-nums" disabled={pending} onChange={(event) => setDiscount(event.target.value)} {...invalid('discount')} />
            {showError('discount')}
          </Field>
        )}
        {parseMoney(discount) > 0 && (
          <Field data-invalid={errorOf('discountReason') ? true : undefined}>
            <FieldLabel htmlFor="discountReason">Motivo del descuento</FieldLabel>
            <Input id="discountReason" value={discountReason} maxLength={300} disabled={pending} onChange={(event) => setReason(event.target.value)} {...invalid('discountReason')} />
            <FieldDescription>No se imprime.</FieldDescription>
            {showError('discountReason')}
          </Field>
        )}
      </div>
      <Field data-invalid={errorOf('notes') ? true : undefined}>
        <FieldLabel htmlFor="notes"><span>Notas para el paciente <span className="font-normal text-muted-foreground">(opcional)</span></span></FieldLabel>
        <Textarea id="notes" value={notes} maxLength={1000} rows={3} disabled={pending} placeholder="Formas de pago, número de citas, qué no incluye…" onChange={(event) => setNotes(event.target.value)} {...invalid('notes')} />
        {showError('notes')}
      </Field>

      {result.error && <Alert variant="destructive"><AlertDescription>{result.error}</AlertDescription></Alert>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <div>
          <p className="text-lg font-semibold tabular-nums">Total {formatPrice(total)}</p>
          <p className="text-xs text-muted-foreground">Ya creado no se edita; si algo cambia, se hace otro.</p>
        </div>
        <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Crear presupuesto'}</Button>
      </div>
    </form>
  );
}
