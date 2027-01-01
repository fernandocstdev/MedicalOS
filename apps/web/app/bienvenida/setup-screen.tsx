'use client';

import { createContext, useContext, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { AuthShell } from '@/components/auth-shell';
import type { ScheduleInterval } from '@/lib/agenda';
import { ScheduleEditor } from '../(clinica)/agenda/medicos/schedule-editor';
import { SetupPreview, type PreviewData } from './setup-preview';

const SetWeek = createContext<(week: ScheduleInterval[]) => void>(() => {});

interface Props {
  /** Lo guardado; encima va lo que se está escribiendo */
  preview:  PreviewData;
  action?:  ReactNode;
  children: ReactNode;
}

/**
 * Marco de la configuración inicial: a un lado, dónde se va a ver lo que se escribe. Se lee de los campos del paso por
 * su `name`, así los formularios son los mismos de Configuración y Agenda. Lleva la llave del paso para empezar de cero.
 */
export function SetupScreen({ preview, action, children }: Props) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [week, setWeek]     = useState<ScheduleInterval[]>();

  const readField = ({ target }: FormEvent<HTMLDivElement>) => {
    const { name, value } = target as HTMLInputElement;
    if (name) setValues((current) => ({ ...current, [name]: value }));
  };

  return (
    <AuthShell size="step" action={action} side={<SetupPreview data={preview} values={values} week={week} />}>
      <div onChange={readField}><SetWeek value={setWeek}>{children}</SetWeek></div>
    </AuthShell>
  );
}

/** El horario no tiene campos con nombre: avisa cómo va quedando la semana. */
export function SetupSchedule(props: Omit<ComponentProps<typeof ScheduleEditor>, 'onChange'>) {
  return <ScheduleEditor {...props} onChange={useContext(SetWeek)} />;
}
