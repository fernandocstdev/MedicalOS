import Link from 'next/link';
import { notFound } from 'next/navigation';
import { canManageSchedule, CLINIC_TIME_ZONES, hasRole, PROVIDER_ADMIN_ROLES } from '@medicalos/types';
import { PersonAvatar } from '@/components/person-avatar';
import { ProviderStatusChip } from '@/components/provider-status';
import { Fact, Facts, Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import { doctorName, initials, suggestedWeek, WEEK_DAYS, type SpecialtyOption, type ProviderDetail } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { activeBranches, placeLabel, usesPlaces, type Branch } from '@/lib/branches';
import { formatDuration, formatPrice, servicesOf, type Service } from '@/lib/services';
import { getMe } from '@/lib/session';
import { updateProvider } from './actions';
import { Blocks } from './blocks';
import { ProfileSection } from './profile-section';
import { getProviders } from './providers';
import { ScheduleSection } from './schedule-section';

async function loadProvider(id: string): Promise<ProviderDetail> {
  try {
    return await apiFetch<ProviderDetail>(`/providers/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}

/** `America/Mexico_City` → `Hora del centro de México`; las demás, con el nombre con que se eligen en Configuración. */
function zoneLabel(timeZone: string) {
  if (timeZone === 'America/Mexico_City') return 'Hora del centro de México';
  const known = CLINIC_TIME_ZONES.find(({ value }) => value === timeZone)?.label.replace(/ \(.*/, '');
  return `Zona horaria: ${known ?? timeZone.replaceAll('_', ' ')}`;
}

/** Un médico: su horario, sus bloqueos, lo que ofrece y sus datos. Se lee primero; cada parte se cambia con su botón. */
export async function ProviderView({ id }: { id: string }) {
  const [me, provider, providers, branches, services, specialties] = await Promise.all([
    getMe(), loadProvider(id), getProviders(), apiFetch<Branch[]>('/branches'), apiFetch<Service[]>('/services'), apiFetch<SpecialtyOption[]>('/specialties'),
  ]);
  const isAdmin     = hasRole(me.user.role, PROVIDER_ADMIN_ROLES);
  const canManage   = canManageSchedule(me.user.role, provider.userId === me.user.id);
  const status      = providers.find((item) => item.id === provider.id)?.status;
  const open        = activeBranches(branches);
  const showPlaces  = usesPlaces(open);
  // Una sucursal cerrada solo se nombra si el horario todavía la usa
  const named       = branches.filter((branch) => branch.isActive || provider.schedule.some(({ branchId }) => branchId === branch.id));
  const hasSchedule = provider.schedule.length > 0;
  const offered     = servicesOf(services, provider.id);
  const profile     = {
    specialty: provider.specialty, licenseNumber: provider.licenseNumber, degreeInstitution: provider.degreeInstitution ?? '', defaultDuration: String(provider.defaultDuration),
  };

  return (
    <article key={provider.id} className="flex min-w-0 flex-col gap-7.5">
      <header className="flex flex-wrap items-center justify-between gap-3.5">
        <div className="flex min-w-0 items-center gap-3.5">
          <PersonAvatar initials={initials(provider)} className="size-12 bg-secondary text-base" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="text-2xl font-semibold tracking-[-0.02em] wrap-anywhere">{doctorName(provider)}</h2>
              {status && <ProviderStatusChip status={status} />}
            </div>
            <p className="wrap-anywhere text-muted-foreground">{provider.specialty} · Cédula {provider.licenseNumber}</p>
          </div>
        </div>
        <Button asChild variant="outline"><Link href={`/agenda?medico=${provider.id}`}>Ver disponibilidad</Link></Button>
      </header>

      <ScheduleSection providerId={provider.id} schedule={hasSchedule || !open[0] ? provider.schedule : suggestedWeek(open[0].id)} hasSchedule={hasSchedule}
        branches={open} showPlaces={showPlaces} canManage={canManage} description={zoneLabel(me.tenant.timezone)}>
        <dl className="divide-y rounded-xl bg-muted px-4">
          {WEEK_DAYS.map(({ dayOfWeek, label }) => {
            const shifts = provider.schedule.filter((interval) => interval.dayOfWeek === dayOfWeek);
            return (
              <div key={dayOfWeek} className="flex gap-4 py-2.5">
                <dt className="w-22 shrink-0 font-medium">{label}</dt>
                <dd className="flex min-w-0 flex-1 flex-col gap-1">
                  {shifts.length === 0 && <span className="text-muted-foreground">No consulta</span>}
                  {shifts.map((shift) => (
                    <span key={shift.startTime} className="flex flex-wrap justify-between gap-x-4">
                      <span className="tabular-nums">{shift.startTime} a {shift.endTime}</span>
                      {showPlaces && <span className="wrap-anywhere text-muted-foreground">{placeLabel(named, shift)}</span>}
                    </span>
                  ))}
                </dd>
              </div>
            );
          })}
        </dl>
      </ScheduleSection>

      <Blocks providerId={provider.id} blocks={provider.blocks} timeZone={me.tenant.timezone} canManage={canManage} />

      <Section title="Servicios" description={`${isAdmin ? 'Se asignan en Configuración. ' : ''}Sin servicio, la cita dura ${formatDuration(provider.defaultDuration)}.`}
        action={isAdmin && <Button asChild variant="outline" size="sm"><Link href="/configuracion/servicios">Ver servicios</Link></Button>}>
        {offered.length === 0 ? (
          <p className="text-muted-foreground">No ofrece servicios del catálogo.</p>
        ) : (
          <ul className="divide-y border-t">
            {offered.map((service) => (
              <li key={service.id} className="flex min-h-9.5 items-center justify-between gap-4 py-2">
                <span className="min-w-0 font-medium wrap-anywhere">{service.name}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">{formatDuration(service.durationMinutes)} · {formatPrice(service.price)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <ProfileSection canEdit={isAdmin} action={updateProvider.bind(null, provider.id, profile)} initial={profile} specialties={specialties}>
        <Facts>
          <Fact label="Especialidad">{provider.specialty}</Fact>
          <Fact label="Cédula profesional">{provider.licenseNumber}</Fact>
          <Fact label="Duración de la consulta">{formatDuration(provider.defaultDuration)}</Fact>
          <Fact label="Título expedido por">{provider.degreeInstitution ?? <span className="text-muted-foreground">Sin registrar</span>}</Fact>
        </Facts>
      </ProfileSection>
    </article>
  );
}
