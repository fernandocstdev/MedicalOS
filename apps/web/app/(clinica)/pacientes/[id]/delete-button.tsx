'use client';

import { useTransition } from 'react';
import { deletePatient } from '../actions';

export function DeletePatientButton({ id }: { id: string }) {
  const [pending, startTransition] = useTransition();
  const onClick = () => {
    if (!window.confirm('¿Dar de baja a este paciente? Su expediente se conserva, pero dejará de aparecer en la lista.')) return;
    startTransition(() => deletePatient(id));
  };
  return (
    <button type="button" className="btn btn-danger" onClick={onClick} disabled={pending}>
      {pending ? 'Dando de baja…' : 'Dar de baja'}
    </button>
  );
}
