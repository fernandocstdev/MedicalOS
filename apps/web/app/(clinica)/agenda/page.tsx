import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';
import { hasRole, PROVIDER_ADMIN_ROLES } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  doctorName, formatDateTime, formatLongDate, formatTime, shiftDate, todayIn,
  type Availability, type Provider,
} from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { getMe } from '@/lib/session';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Espacios libres de un médico en un día, en la hora de la clínica. */
export default async function AvailabilityPage(props: PageProps<'/agenda'>) {
  const params = await props.searchParams;
  const [me, providers] = await Promise.all([getMe(), apiFetch<Provider[]>('/providers')]);
  const timeZone = me.tenant.timezone;

  if (providers.length === 0) {
    const isAdmin = hasRole(me.user.role, PROVIDER_ADMIN_ROLES);
    return (
      <>
        <PageHeader title="Disponibilidad" />
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-muted-foreground">
              {isAdmin
                ? 'Para usar la agenda, primero registra a los médicos y su horario.'
                : 'Aún no hay médicos registrados. Pide a un administrador que los dé de alta.'}
            </p>
            {isAdmin && <Button asChild><Link href="/agenda/medicos/nuevo">Agregar médico</Link></Button>}
          </CardContent>
        </Card>
      </>
    );
  }

  const today = todayIn(timeZone);
  const date  = typeof params.fecha === 'string' && DATE_PATTERN.test(params.fecha) ? params.fecha : today;
  const own   = providers.find((provider) => provider.userId === me.user.id);
  const provider = providers.find((item) => item.id === params.medico) ?? own ?? providers[0];

  const availability = await apiFetch<Availability>(
    `/providers/${provider.id}/availability?${new URLSearchParams({ date })}`,
  );
  const dayHref = (target: string) => `/agenda?${new URLSearchParams({ medico: provider.id, fecha: target })}`;

  return (
    <>
      <PageHeader title="Disponibilidad" description="Espacios libres para agendar, en la hora de la clínica." />

      <Form action="/agenda" className="mb-4 flex flex-wrap items-end gap-2">
        <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm">
          <span className="font-medium">Médico</span>
          <NativeSelect name="medico" defaultValue={provider.id} className="w-full">
            {providers.map((item) => (
              <NativeSelectOption key={item.id} value={item.id}>{doctorName(item)} · {item.specialty}</NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Fecha</span>
          <Input type="date" name="fecha" defaultValue={date} min={today} className="w-auto" />
        </label>
        <Button type="submit" variant="outline">Ver</Button>
      </Form>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="first-letter:uppercase">{formatLongDate(date)}</CardTitle>
            <CardDescription>
              {doctorName(provider)} · consultas de {availability.durationMinutes} min
            </CardDescription>
          </div>
          <div className="flex gap-1">
            <Button asChild variant="outline" size="icon" aria-label="Día anterior" aria-disabled={date <= today}
              className={date <= today ? 'pointer-events-none opacity-50' : undefined}>
              <Link href={dayHref(shiftDate(date, -1))} tabIndex={date <= today ? -1 : undefined}><ChevronLeftIcon /></Link>
            </Button>
            {date !== today && <Button asChild variant="outline"><Link href={dayHref(today)}>Hoy</Link></Button>}
            <Button asChild variant="outline" size="icon" aria-label="Día siguiente">
              <Link href={dayHref(shiftDate(date, 1))}><ChevronRightIcon /></Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {availability.schedule.length === 0
              ? 'No consulta este día.'
              : `Horario: ${availability.schedule.map((range) => `${range.startTime}–${range.endTime}`).join(' y ')}`}
          </p>

          {availability.blocks.length > 0 && (
            <ul className="flex flex-col gap-1 rounded-lg bg-muted px-3 py-2 text-sm">
              {availability.blocks.map((block) => (
                <li key={block.id}>
                  <span className="font-medium">Bloqueado</span> {formatDateTime(block.startsAt, timeZone)} – {formatDateTime(block.endsAt, timeZone)}
                  {block.reason && <span className="text-muted-foreground"> · {block.reason}</span>}
                </li>
              ))}
            </ul>
          )}

          {availability.slots.length > 0 ? (
            <ul aria-label="Espacios libres" className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
              {availability.slots.map((slot) => (
                <li key={slot.startsAt}
                  className="rounded-lg border border-secondary bg-secondary px-2 py-2 text-center text-sm font-medium text-secondary-foreground tabular-nums">
                  {formatTime(slot.startsAt, timeZone)}
                </li>
              ))}
            </ul>
          ) : availability.schedule.length > 0 && (
            <p className="py-4 text-center text-muted-foreground">No quedan espacios libres este día.</p>
          )}

          {availability.schedule.length === 0 && (
            <p className="text-sm">
              <Link href={`/agenda/medicos/${provider.id}`} className="text-primary underline">Ver horario del médico</Link>
            </p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
