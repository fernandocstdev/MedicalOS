'use client';

import { ActionForm } from '@/components/action-form';
import { addMovement, closeCash, openCash } from '../actions';

export function OpenCashForm({ branchId }: { branchId: string }) {
  return (
    <ActionForm id={`open-${branchId}`} submit="Abrir caja" action={(values) => openCash(branchId, values)} fields={[
      { name: 'openingAmount', label: 'Efectivo con el que abre', money: true },
    ]} />
  );
}

export function MovementForm({ id }: { id: string }) {
  return (
    <ActionForm id="movement" submit="Registrar movimiento" variant="outline" action={(values) => addMovement(id, values)} fields={[
      { name: 'kind', label: 'Tipo', options: [{ value: 'OUT', label: 'Salida' }, { value: 'IN', label: 'Entrada' }] },
      { name: 'amount', label: 'Monto', money: true },
      { name: 'concept', label: 'Concepto', maxLength: 200 },
    ]} />
  );
}

export function CloseCashForm({ id }: { id: string }) {
  return (
    <ActionForm id="close" submit="Cerrar caja" action={(values) => closeCash(id, values)} fields={[
      { name: 'countedAmount', label: 'Efectivo contado', money: true },
      { name: 'notes', label: 'Notas', optional: true, maxLength: 300 },
    ]} />
  );
}
