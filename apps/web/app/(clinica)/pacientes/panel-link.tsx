'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ComponentProps } from 'react';
import { PATIENT_FILTERS } from '@/lib/patients';

/** De la dirección, solo lo que cambia la lista (la ficha también guarda ahí su pestaña). */
export function listQuery(params: URLSearchParams): string {
  const query = new URLSearchParams();
  for (const name of ['q', ...PATIENT_FILTERS, 'page']) {
    const value = params.get(name)?.trim();
    if (value) query.set(name, value);
  }
  return query.toString();
}

/** Enlace entre la ficha y sus historiales: la lista de la izquierda conserva lo que se había filtrado. */
export function PanelLink({ href, view, ...props }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string; /** Apartado que se abre */ view?: string }) {
  const query = new URLSearchParams(listQuery(useSearchParams()));
  if (view) query.set('vista', view);
  return <Link href={`${href}${query.size > 0 ? `?${query}` : ''}`} {...props} />;
}
