'use client';

import { CalendarIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import type { ScheduleInterval } from '@/lib/agenda';
import type { Branch } from '@/lib/branches';
import { ScheduleEditor } from './schedule-editor';
import { useEditing } from './use-editing';

interface Props {
  providerId:  string;
  /** El guardado, o una propuesta si aún no tiene */
  schedule:    ScheduleInterval[];
  hasSchedule: boolean;
  branches:    Branch[];
  showPlaces:  boolean;
  canManage:   boolean;
  description: string;
  /** El horario para leer */
  children:    ReactNode;
}

/** Horario semanal: se lee como resumen y se cambia con su botón. Sin horario, invita a definirlo. */
export function ScheduleSection({ providerId, schedule, hasSchedule, branches, showPlaces, canManage, description, children }: Props) {
  const { editing, open, close, triggerId, formRef } = useEditing();

  if (editing) {
    return (
      <Section title="Horario" description={showPlaces ? 'Cada turno, con su hora y su lugar.' : 'Puede haber varios turnos en un día.'}>
        <div ref={formRef} tabIndex={-1} role="group" aria-label="Editar horario" className="outline-none">
          <ScheduleEditor providerId={providerId} schedule={schedule} suggested={!hasSchedule} branches={branches} showPlaces={showPlaces} onClose={close} />
        </div>
      </Section>
    );
  }
  if (!hasSchedule) {
    return (
      <Section title="Horario">
        <div className="flex flex-col items-center gap-3 rounded-xl bg-muted px-5 py-8 text-center">
          <CalendarIcon aria-hidden className="size-6 text-muted-foreground" strokeWidth={1.5} />
          <p>Aún no tiene horario.<span className="block text-xs text-muted-foreground">Mientras no lo tenga, no se le pueden agendar citas.</span></p>
          {canManage && <Button id={triggerId} type="button" onClick={open}>Definir horario</Button>}
        </div>
      </Section>
    );
  }
  return (
    <Section title="Horario" description={description}
      action={canManage && <Button id={triggerId} type="button" variant="outline" size="sm" onClick={open}>Editar horario</Button>}>
      {children}
    </Section>
  );
}
