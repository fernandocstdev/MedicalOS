'use client';

import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { differenceText } from '@/lib/billing';
import { formatPrice } from '@/lib/services';
import { addMovement, closeCash, openCash } from '../actions';

export function OpenCashForm({ branchId }: { branchId: string }) {
  return (
    <ActionForm id={`open-${branchId}`} stacked submit="Abrir caja" action={(values) => openCash(branchId, values)} footer={() => <span />} fields={[
      { name: 'openingAmount', label: 'Efectivo con el que abre', money: true },
    ]} />
  );
}

/** Entrada o salida de efectivo que no es un cobro. */
export function MovementButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild><Button type="button" variant="outline">Entrada o salida</Button></SheetTrigger>
      <SheetContent>
        <header className="flex flex-col gap-1 px-6 pt-6 pr-16 pb-4">
          <SheetTitle className="text-lg font-medium">Entrada o salida de efectivo</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">Lo que no es un cobro: cambio, compras, retiros.</SheetDescription>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
          <ActionForm id={`movement-${id}`} stacked submit="Registrar" action={(values) => addMovement(id, values)} onDone={() => setOpen(false)} fields={[
            { name: 'kind', label: 'Tipo', segmented: true, options: [{ value: 'OUT', label: 'Salida' }, { value: 'IN', label: 'Entrada' }] },
            { name: 'amount', label: 'Monto', money: true },
            { name: 'concept', label: 'Concepto', maxLength: 200 },
          ]} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** `expected`: lo que debe haber; al escribir lo contado se ve la diferencia antes de cerrar. */
export function CloseCashForm({ id, expected }: { id: string; expected: string }) {
  const difference = (counted: string) => {
    const amount = Number(counted.replace(/[$,\s]/g, ''));
    return counted.trim() === '' || Number.isNaN(amount) ? 'Falta contar el efectivo' : differenceText((amount - Number(expected)).toFixed(2), formatPrice);
  };
  return (
    <ActionForm id={`close-${id}`} stacked submit="Cerrar caja" action={(values) => closeCash(id, values)}
      footer={({ countedAmount }) => <span role="status" className="tabular-nums">{difference(countedAmount)}</span>} fields={[
        { name: 'countedAmount', label: 'Efectivo contado', money: true, placeholder: 'Cuenta el dinero y escríbelo' },
        { name: 'notes', label: 'Notas', optional: true, maxLength: 300 },
      ]} />
  );
}
