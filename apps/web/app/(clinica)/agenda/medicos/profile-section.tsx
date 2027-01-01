'use client';

import Link from 'next/link';
import { startTransition, type ReactNode } from 'react';
import { Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import type { SpecialtyOption } from '@/lib/agenda';
import { ProviderProfileForm, type ProfileAction, type ProfileValues } from './provider-profile-form';
import { useEditing } from './use-editing';

interface Props {
  canEdit:     boolean;
  action:      ProfileAction;
  initial:     ProfileValues;
  specialties: SpecialtyOption[];
  /** Los datos para leer */
  children:    ReactNode;
}

/** Datos que salen en recetas y constancias. Solo los cambia quien administra la clínica. */
export function ProfileSection({ canEdit, action, initial, specialties, children }: Props) {
  const { editing, open, close, triggerId, formRef } = useEditing();

  return editing ? (
    <Section title="Datos profesionales" description={<>Los campos de la consulta dependen de la especialidad. Se cambian en <Link href="/configuracion/formularios" className="link">Configuración → Formularios</Link>.</>}>
      <div ref={formRef} tabIndex={-1} role="group" aria-label="Editar datos profesionales" className="mt-3 outline-none">
        <ProviderProfileForm initial={initial} specialties={specialties} onCancel={close}
          action={async (prev, formData) => {
            const result = await action(prev, formData);
            if (result.saved) startTransition(close);
            return result;
          }} />
      </div>
    </Section>
  ) : (
    <Section title="Datos profesionales" description="Salen en sus recetas y constancias."
      action={canEdit && <Button id={triggerId} type="button" variant="outline" size="sm" onClick={open}>Editar datos</Button>}>
      {children}
    </Section>
  );
}
