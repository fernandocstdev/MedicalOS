'use client';

import { SearchIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { searchPatients } from '@/app/(clinica)/pacientes/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { canSearchPatients, formatPhone, type PatientRef } from '@/lib/patients';

interface Props {
  /** id del input de búsqueda, para enlazarlo con su `FieldLabel`. */
  id:        string;
  /** Nombre del campo oculto que viaja con el formulario. */
  name:      string;
  value:     PatientRef | null;
  onChange:  (patient: PatientRef | null) => void;
  invalid?:  boolean;
}

/** Busca un paciente activo por nombre, teléfono, correo, CURP o número de expediente y lo deja elegido. */
export function PatientPicker({ id, name, value, onChange, invalid }: Props) {
  const [query, setQuery]     = useState('');
  const [results, setResults] = useState<PatientRef[]>([]);
  const [searching, startSearching] = useTransition();
  const listId = `${id}-results`;

  // Búsqueda con una pausa corta para no consultar en cada tecla
  useEffect(() => {
    if (value || !canSearchPatients(query)) { setResults([]); return; }
    const timer = setTimeout(() => startSearching(async () => setResults(await searchPatients(query))), 250);
    return () => clearTimeout(timer);
  }, [query, value]);

  return (
    <>
      <input type="hidden" name={name} value={value?.id ?? ''} />
      {value ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2">
          <div>
            <div className="text-sm font-medium">{value.firstName} {value.lastName}</div>
            <div className="text-xs text-muted-foreground tabular-nums">{formatPhone(value.phone)}</div>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={() => { onChange(null); setQuery(''); }}>
            <XIcon /> Cambiar
          </Button>
        </div>
      ) : (
        <div>
          <div className="relative">
            <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id={id} value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder="Nombre, teléfono, correo, CURP o expediente" autoComplete="off" className="pl-9"
              aria-invalid={invalid ? true : undefined} aria-controls={listId} />
          </div>
          {canSearchPatients(query) && (
            <ul id={listId} role="listbox" aria-label="Pacientes encontrados"
              className="mt-2 flex flex-col divide-y rounded-lg border bg-card">
              {searching && results.length === 0 ? (
                <li className="px-3 py-2 text-sm text-muted-foreground">Buscando…</li>
              ) : results.length === 0 ? (
                <li className="px-3 py-2 text-sm text-muted-foreground">
                  Sin resultados.{' '}
                  <Link href="/pacientes/nuevo" target="_blank" className="text-primary underline">Registrar paciente</Link>
                </li>
              ) : results.map((item) => (
                <li key={item.id} role="option" aria-selected={false}>
                  <button type="button" onClick={() => onChange(item)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50">
                    <span className="font-medium">{item.lastName}, {item.firstName}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{formatPhone(item.phone)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
