import type { ReactNode } from 'react';
import { ClinicPreview, Placeholder, PREVIEW_CARD } from '@/components/clinic-preview';
import { WEEK_DAYS, type ScheduleInterval } from '@/lib/agenda';
import { formatPhone } from '@/lib/patients';
import { formatDuration, formatPrice, type Service } from '@/lib/services';
import { cn } from '@/lib/utils';
import { OTHER_SPECIALTY } from '../(clinica)/agenda/medicos/provider-profile-form';

/** Lo guardado que enseña cada paso. Las llaves de `values` son los `name` de sus campos. */
export type PreviewData =
  | { kind: 'letterhead'; clinicName: string; /** Quién firma; sin él, su lugar vacío */ doctor: string | null; values: Record<string, string> }
  | { kind: 'week'; week: ScheduleInterval[] }
  | { kind: 'services'; services: Pick<Service, 'id' | 'name' | 'durationMinutes' | 'price'>[]; values: Record<string, string> }
  | { kind: 'notice'; clinicName: string; values: Record<string, string> }
  | { kind: 'clinic'; name: string; host: string; firstName: string };

interface Props {
  data:    PreviewData;
  /** Lo que se está escribiendo */
  values:  Record<string, string>;
  week?:   ScheduleInterval[];
}

/** Dónde se va a ver lo que se escribe en el paso actual. Decorativa: el formulario ya lo dice todo. */
export function SetupPreview({ data, values, week }: Props) {
  switch (data.kind) {
    case 'letterhead': return <Letterhead {...data} values={{ ...data.values, ...values }} />;
    case 'week':       return <Week week={week ?? data.week} />;
    case 'services':   return <Services services={data.services} values={{ ...data.values, ...values }} />;
    case 'notice':     return <Notice clinicName={data.clinicName} values={{ ...data.values, ...values }} />;
    case 'clinic':     return <ClinicPreview {...data} />;
  }
}

function Frame({ caption, className, children }: { caption: string; className?: string; children: ReactNode }) {
  return (
    <div className="flex w-full max-w-100 flex-col gap-3.5 text-xs leading-normal">
      <p className="text-center text-muted-foreground">{caption}</p>
      <div className={cn(PREVIEW_CARD, 'p-6.5', className)}>{children}</div>
    </div>
  );
}

/** El dato, o su lugar mientras no se escribe. */
const Value = ({ width, className, children }: { width: string; className?: string; children?: string | false | null }) =>
  children ? <span className={cn('line-clamp-3 wrap-anywhere', className)}>{children}</span> : <Placeholder className={cn('my-1.25', width)} />;

/** Mismo acomodo que `DocumentLetterhead`; siempre en blanco, como el papel. */
function Letterhead({ clinicName, doctor, values }: { clinicName: string; doctor: string | null; values: Record<string, string> }) {
  const signs = values.attends === 'no' ? null : doctor;
  const text  = (name: string) => values[name]?.trim();
  const phone = text('phone');
  return (
    <Frame caption="Así salen tus datos en las recetas" className="paper">
      <div className="flex justify-between gap-5 border-b pb-4">
        <div className="min-w-0 flex-1">
          <Value width="w-4/5" className="text-sm font-semibold">{signs}</Value>
          <Value width="w-11/20">{signs && values.specialty !== OTHER_SPECIALTY && text('specialty')}</Value>
          <Value width="w-9/10">{signs && text('licenseNumber') && `Cédula profesional ${text('licenseNumber')}`}</Value>
          <Value width="w-7/10">{signs && text('degreeInstitution')}</Value>
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-end text-right">
          <span className="line-clamp-2 font-semibold wrap-anywhere">{clinicName}</span>
          <Value width="w-32">{text('address')}</Value>
          <Value width="w-20">{phone && `Tel. ${formatPhone(phone)}`}</Value>
        </div>
      </div>
      <p className="mt-4 mb-3.5 text-sm font-semibold">Receta</p>
      <div className="flex flex-col gap-2.5"><Placeholder className="w-13/25" /><Placeholder className="w-4/5" /><Placeholder className="w-16/25" /></div>
      <div className="mx-auto mt-26 flex w-42 justify-center border-t border-muted-foreground/50 pt-2"><Placeholder className="w-3/5" /></div>
    </Frame>
  );
}

const minutes = (time: string) => { const [hour, minute] = time.split(':').map(Number); return hour * 60 + minute; };

/** La semana con sus turnos, de 7:00 a 21:00 o más si atiende fuera de esas horas. */
function Week({ week }: { week: ScheduleInterval[] }) {
  // Una hora a medio escribir llega vacía
  const shifts = week.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, start: minutes(startTime), end: minutes(endTime) })).filter(({ start, end }) => end > start);
  const from   = Math.min(7, ...shifts.map(({ start }) => Math.floor(start / 60)));
  const to     = Math.max(21, ...shifts.map(({ end }) => Math.ceil(end / 60)));
  const at     = (minute: number) => `${((minute - from * 60) / ((to - from) * 60)) * 100}%`;
  const hours  = Array.from({ length: Math.ceil((to - from) / 3) }, (_, index) => from + 1 + index * 3).filter((hour) => hour < to);
  return (
    <Frame caption="Así se abre tu agenda" className="p-5.5">
      <div className="mb-2 flex gap-1.25 pl-9.5">
        {WEEK_DAYS.map(({ dayOfWeek, label }) => (
          <span key={dayOfWeek} className={cn('flex-1 text-center font-medium', !shifts.some((shift) => shift.dayOfWeek === dayOfWeek) && 'text-muted-foreground')}>{label[0]}</span>
        ))}
      </div>
      <div className="relative h-80">
        {hours.map((hour) => (
          <span key={hour} className="absolute inset-x-0 border-t" style={{ top: at(hour * 60) }}>
            <span className="absolute -top-2 left-0 w-8 bg-card text-[0.6875rem] leading-4 text-muted-foreground tabular-nums">{hour}:00</span>
          </span>
        ))}
        <div className="absolute inset-y-0 right-0 left-9.5 flex gap-1.25">
          {WEEK_DAYS.map(({ dayOfWeek }) => (
            <span key={dayOfWeek} className="relative flex-1">
              {shifts.filter((shift) => shift.dayOfWeek === dayOfWeek).map(({ start, end }, index) => (
                <span key={index} className="absolute inset-x-0 rounded-md border-l-2 border-brand bg-status-info-soft" style={{ top: at(start), height: `${((end - start) / ((to - from) * 60)) * 100}%` }} />
              ))}
            </span>
          ))}
        </div>
      </div>
    </Frame>
  );
}

const MAX_SERVICES = 5;

/** Los servicios como se eligen al agendar; al final, en gris, el que se está escribiendo. */
function Services({ services, values }: { services: Pick<Service, 'id' | 'name' | 'durationMinutes' | 'price'>[]; values: Record<string, string> }) {
  const name   = values.name?.trim();
  const price  = Number((values.price ?? '').replace(/[$,\s]/g, ''));
  const detail = (duration: number, amount: string | number) => [duration > 0 && formatDuration(duration), Number(amount) > 0 && formatPrice(amount)].filter(Boolean).join(' · ');
  const rows   = [
    ...services.slice(-MAX_SERVICES).map((service) => ({ id: service.id, name: service.name, detail: detail(service.durationMinutes, service.price), draft: false })),
    ...(name ? [{ id: 'draft', name, detail: detail(Number(values.durationMinutes), price), draft: true }] : []),
  ];
  return (
    <Frame caption="Así los eliges al agendar">
      <p className="mb-2.5 text-sm font-semibold">Agendar cita</p>
      <p className="mb-1 text-muted-foreground">Servicio</p>
      <div className="divide-y rounded-lg border px-3">
        {rows.map((row) => (
          <div key={row.id} className={cn('flex justify-between gap-3.5 py-2.5', row.draft && 'text-muted-foreground')}>
            <span className="line-clamp-2 min-w-0 font-medium wrap-anywhere">{row.name}</span>
            <span className="whitespace-nowrap tabular-nums">{row.detail}</span>
          </div>
        ))}
        {rows.length === 0 && <div className="py-3.5"><Placeholder className="w-1/2" /></div>}
      </div>
      <p className="mt-4 mb-2 text-muted-foreground">Hora</p>
      <div className="flex flex-wrap gap-1.5">
        {['09:00', '09:30', '10:00', '10:30'].map((time, index) => (
          <span key={time} className={cn('rounded-lg border px-3 py-1 tabular-nums', index === 1 && 'border-primary bg-primary text-primary-foreground')}>{time}</span>
        ))}
      </div>
    </Frame>
  );
}

/** El principio del aviso público (`/aviso-de-privacidad`). */
function Notice({ clinicName, values }: { clinicName: string; values: Record<string, string> }) {
  const text = (name: string) => values[name]?.trim();
  return (
    <Frame caption="Así lo leen tus pacientes">
      <p className="text-base font-semibold tracking-[-0.01em]">Aviso de privacidad integral</p>
      <p className="mb-4.5 line-clamp-2 text-muted-foreground wrap-anywhere">{clinicName}</p>
      <p className="font-semibold">Responsable de tus datos</p>
      <Value width="w-7/10">{text('legalName')}</Value>
      <Value width="w-9/10">{text('privacyAddress')}</Value>
      <div className="mt-2.5 mb-4.5 flex flex-col gap-2"><Placeholder className="w-19/20" /><Placeholder className="w-4/5" /></div>
      <p className="font-semibold">Tus derechos ARCO</p>
      <p>Escribe a:</p>
      <Value width="w-3/5">{text('privacyEmail')}</Value>
      <div className="mt-2.5 flex flex-col gap-2"><Placeholder className="w-9/10" /><Placeholder className="w-3/4" /><Placeholder className="w-17/20" /></div>
    </Frame>
  );
}
