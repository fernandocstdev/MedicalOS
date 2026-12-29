import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { canManageSchedule, hasRole, PROVIDER_ADMIN_ROLES } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { doctorName, WEEK_DAYS, type SpecialtyOption, type ProviderDetail } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { activeBranches, placeLabel, usesPlaces, type Branch } from '@/lib/branches';
import { formatDuration, formatPrice, servicesOf, type Service } from '@/lib/services';
import { getMe } from '@/lib/session';
import { updateProvider } from '../actions';
import { ProviderProfileForm } from '../provider-profile-form';
import { Blocks } from './blocks';
import { ScheduleEditor } from './schedule-editor';

async function loadProvider(id: string): Promise<ProviderDetail> {
  try {
    return await apiFetch<ProviderDetail>(`/providers/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}

export default async function ProviderPage(props: PageProps<'/agenda/medicos/[id]'>) {
  const { id } = await props.params;
  const [me, provider, branches, services, specialties] = await Promise.all([
    getMe(), loadProvider(id), apiFetch<Branch[]>('/branches'), apiFetch<Service[]>('/services'),
    apiFetch<SpecialtyOption[]>('/specialties'),
  ]);
  const offered = servicesOf(services, provider.id);
  const showPlaces = usesPlaces(activeBranches(branches));
  const isAdmin   = hasRole(me.user.role, PROVIDER_ADMIN_ROLES);
  const canManage = canManageSchedule(me.user.role, provider.userId === me.user.id);
  const profile   = {
    specialty: provider.specialty, licenseNumber: provider.licenseNumber, degreeInstitution: provider.degreeInstitution ?? '', defaultDuration: String(provider.defaultDuration),
  };

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/agenda/medicos"><ArrowLeftIcon /> Médicos</Link>
      </Button>
      <PageHeader
        title={doctorName(provider)}
        description={`${provider.specialty} · Cédula ${provider.licenseNumber}`}
        actions={<Button asChild variant="outline"><Link href={`/agenda?medico=${provider.id}`}>Ver disponibilidad</Link></Button>}
      />

      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Horario semanal</CardTitle>
            <CardDescription>Hora de la clínica ({me.tenant.timezone.replace('_', ' ')}).</CardDescription>
          </CardHeader>
          <CardContent>
            {canManage ? (
              <ScheduleEditor providerId={provider.id} schedule={provider.schedule} branches={activeBranches(branches)} showPlaces={showPlaces} />
            ) : (
              <dl className="flex flex-col divide-y">
                {WEEK_DAYS.map(({ dayOfWeek, label }) => {
                  const ranges = provider.schedule.filter((interval) => interval.dayOfWeek === dayOfWeek);
                  return (
                    <div key={dayOfWeek} className="flex gap-4 py-2 text-sm">
                      <dt className="w-28 font-medium">{label}</dt>
                      <dd className={ranges.length ? 'tabular-nums' : 'text-muted-foreground'}>
                        {ranges.length
                          ? ranges.map((r) => `${r.startTime}–${r.endTime}${showPlaces ? ` (${placeLabel(branches, r)})` : ''}`).join(', ')
                          : 'No consulta'}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Servicios</CardTitle>
            <CardDescription>
              Sin servicio, la cita dura la consulta estándar ({formatDuration(provider.defaultDuration)}).
              {isAdmin && <> Los servicios se asignan en <Link href="/configuracion/servicios" className="text-primary hover:underline">Configuración</Link>.</>}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {offered.length === 0 ? (
              <p className="text-sm text-muted-foreground">No ofrece servicios del catálogo.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {offered.map((service) => (
                  <li key={service.id} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm">
                    <span className="font-medium">{service.name}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatDuration(service.durationMinutes)} · {formatPrice(service.price)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bloqueos</CardTitle>
            <CardDescription>Periodos en los que no se agendan citas: vacaciones, congresos, juntas.</CardDescription>
          </CardHeader>
          <CardContent>
            <Blocks providerId={provider.id} blocks={provider.blocks} timeZone={me.tenant.timezone} canManage={canManage} />
          </CardContent>
        </Card>

        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle>Perfil</CardTitle>
              <CardDescription>
                Los campos de la consulta dependen de la especialidad. Se cambian en{' '}
                <Link href="/configuracion/formularios" className="text-primary hover:underline">Configuración → Formularios</Link>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ProviderProfileForm action={updateProvider.bind(null, provider.id, profile)} initial={profile}
                specialties={specialties} />
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
