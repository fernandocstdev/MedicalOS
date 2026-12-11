'use client';

import { useState } from 'react';
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from '@medicalos/types';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Charge } from '@/lib/billing';
import { formatFolio } from '@/lib/documents';
import { formatPrice } from '@/lib/services';
import { cancelCharge, payCharge, refundCharge, updateDiscount } from '../actions';

const METHOD_OPTIONS = PAYMENT_METHODS.map((value) => ({ value, label: PAYMENT_METHOD_LABELS[value] }));

export function PaymentForm({ id, balance }: { id: string; balance: string }) {
  return (
    <ActionForm id="pay" submit="Registrar pago" action={(values) => payCharge(id, values)} fields={[
      { name: 'amount', label: 'Monto', money: true, initial: balance },
      { name: 'method', label: 'Forma de pago', options: METHOD_OPTIONS },
      { name: 'notes', label: 'Referencia', optional: true, maxLength: 300 },
    ]} />
  );
}

/** Solo administrador: lo que corrige un cobro ya hecho. */
export function Corrections({ charge }: { charge: Charge }) {
  const [mode, setMode] = useState<'refund' | 'discount' | 'cancel' | null>(null);
  const refundable = charge.payments.filter((payment) => Number(payment.refundable) > 0);
  const options = [
    ...(refundable.length > 0 ? [['refund', 'Reembolsar'] as const] : []),
    ['discount', 'Cambiar descuento'] as const,
    ...(Number(charge.paid) === 0 ? [['cancel', 'Cancelar cobro'] as const] : []),
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Correcciones</CardTitle>
        <CardDescription>Los pagos no se editan ni se borran: se reembolsan. Todo queda en el historial.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {options.map(([value, label]) => (
            <Button key={value} type="button" variant="outline" size="sm" aria-expanded={mode === value} onClick={() => setMode(mode === value ? null : value)}>{label}</Button>
          ))}
        </div>
        {mode === 'refund' && refundable.length > 0 && (
          <ActionForm key={`refund-${charge.paid}`} id="refund" submit="Reembolsar" variant="destructive" action={(values) => refundCharge(charge.id, values)} fields={[
            { name: 'paymentId', label: 'Pago', options: refundable.map((item) => ({ value: item.id, label: `${formatFolio(item.folio)} · quedan ${formatPrice(item.refundable)}` })) },
            { name: 'amount', label: 'Monto', money: true },
            { name: 'method', label: 'Se devuelve en', options: METHOD_OPTIONS },
            { name: 'reason', label: 'Motivo', maxLength: 300 },
          ]} />
        )}
        {mode === 'discount' && (
          <ActionForm key={`discount-${charge.discount}`} id="discount" submit="Guardar descuento" variant="outline" action={(values) => updateDiscount(charge.id, values)} fields={[
            { name: 'discount', label: 'Descuento total', money: true, initial: charge.discount },
            { name: 'discountReason', label: 'Motivo', maxLength: 300, initial: charge.discountReason ?? '' },
          ]} />
        )}
        {mode === 'cancel' && Number(charge.paid) === 0 && (
          <ActionForm id="cancel" submit="Cancelar cobro" variant="destructive" action={(values) => cancelCharge(charge.id, values)} fields={[
            { name: 'reason', label: 'Motivo', maxLength: 300 },
          ]} />
        )}
      </CardContent>
    </Card>
  );
}
