import { auth } from '@clerk/nextjs/server';
import { CheckIcon } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { AuthShell } from '@/components/auth-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { doctorName, type Provider, type ProviderDetail, type ScheduleInterval } from '@/lib/agenda';
import { ApiError, apiFetch, isRootPortal } from '@/lib/api-client';
import { activeBranches, usesPlaces, type Branch } from '@/lib/branches';
import { SETUP_STEPS, setupHref, type Onboarding, type SetupSlug } from '@/lib/onboarding';
import { getPrivacyNotice } from '@/lib/privacy-notice';
import { formatDuration, formatPrice, type Service } from '@/lib/services';
import { getMe, type Me } from '@/lib/session';
import { cn } from '@/lib/utils';
import { createOwnProvider } from '../(clinica)/agenda/medicos/actions';
import { ScheduleEditor } from '../(clinica)/agenda/medicos/[id]/schedule-editor';
import { ProviderProfileForm } from '../(clinica)/agenda/medicos/provider-profile-form';
import { savePrivacyInSetup } from '../(clinica)/configuracion/(clinica-admin)/aviso-de-privacidad/actions';
import { PrivacyForm } from '../(clinica)/configuracion/(clinica-admin)/aviso-de-privacidad/privacy-form';
import { createServiceInSetup } from '../(clinica)/configuracion/(clinica-admin)/servicios/actions';
import { ServiceForm } from '../(clinica)/configuracion/(clinica-admin)/servicios/service-form';
import { finishSetup, saveClinicStep } from './actions';
import { ClinicForm } from './clinic-form';

export const metadata = { title: 'Configura tu consultorio · MedicalOS' };

interface Step {
  title:       string;
  description: string;
  content:     ReactNode;
  /** Texto para avanzar sin guardar; por defecto, "Saltar este paso" o "Continuar" si ya está hecho */
  skipLabel?:  string;
  /** Adónde avanza, si no es el paso siguiente */
  skipTo?:     SetupSlug;
}

/** Sesión del administrador; cualquier otro caso lo resuelve el inicio (elegir clínica, sin acceso…). */
async function requireAdmin(): Promise<Me> {
  if (await isRootPortal()) redirect('/cuenta');
  const { orgId } = await auth();
  if (!orgId) redirect('/seleccionar-clinica');
  let me: Me;
  try {
    me = await getMe();
  } catch (error) {
    if (error instanceof ApiError && (error.status === 403 || error.status === 404)) redirect('/');
    throw error;
  }
  if (!hasRole(me.user.role, CLINIC_SETTINGS_ROLES)) redirect('/');
  return me;
}

/**
 * Configuración inicial de una clínica recién registrada. Cada paso guarda con los mismos formularios que
 * Configuración y Agenda, y se puede saltar; al volver, abre en el primero que falte.
 */
export default async function WelcomePage(props: PageProps<'/bienvenida'>) {
  const me = await requireAdmin();
  const [{ paso }, onboarding] = await Promise.all([props.searchParams, apiFetch<Onboarding>('/clinic/onboarding')]);

  const slugs: SetupSlug[] = [...SETUP_STEPS.map(({ slug }) => slug), 'listo'];
  const current = slugs.find((slug) => slug === paso)
    ?? SETUP_STEPS.find(({ key }) => !onboarding.steps[key])?.slug
    ?? 'listo';
  if (current === 'listo') return <Finished me={me} onboarding={onboarding} />;

  const index = slugs.indexOf(current);
  const done  = onboarding.steps[SETUP_STEPS[index].key];
  const step  = await STEPS[current](me);

  return (
    <AuthShell className="max-w-2xl">
      <div className="mb-6 flex items-center justify-between gap-4">
        <p className="min-w-0 truncate text-sm text-muted-foreground">{me.tenant.name}</p>
        <form action={finishSetup}>
          <Button type="submit" variant="ghost" size="sm">{onboarding.completed ? 'Volver al inicio' : 'Terminar después'}</Button>
        </form>
      </div>
      <Progress current={index} onboarding={onboarding} />

      <h1 className="text-2xl leading-tight font-medium tracking-[-0.03em] text-balance sm:text-[28px]">{step.title}</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">{step.description}</p>
      {step.content}

      <div className="mt-4 flex items-center justify-between gap-2">
        {index > 0 ? <Button asChild variant="ghost"><Link href={setupHref(slugs[index - 1])}>Atrás</Link></Button> : <span />}
        <Button asChild variant={done ? 'outline' : 'ghost'}>
          <Link href={setupHref(done ? slugs[index + 1] : step.skipTo ?? slugs[index + 1])}>
            {done ? 'Continuar' : step.skipLabel ?? 'Saltar este paso'}
          </Link>
        </Button>
      </div>
    </AuthShell>
  );
}

/** Los pasos y cuáles ya están; en móvil, solo el nombre del actual. */
function Progress({ current, onboarding }: { current: number; onboarding: Onboarding }) {
  return (
    <nav aria-label="Pasos de la configuración" className="mb-8">
      <ol className="flex items-center gap-1 sm:justify-between">
        {SETUP_STEPS.map(({ key, slug, label }, index) => {
          const isCurrent = index === current;
          return (
            <li key={key}>
              <Link href={setupHref(slug)} aria-current={isCurrent ? 'step' : undefined}
                className={cn('flex min-h-11 items-center gap-2 rounded-lg px-1.5 text-sm transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  isCurrent ? 'font-medium text-foreground' : 'text-muted-foreground')}>
                <span aria-hidden className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-xs tabular-nums',
                  isCurrent ? 'bg-primary text-primary-foreground' : onboarding.steps[key] ? 'bg-secondary text-accent-foreground' : 'border border-input')}>
                  {onboarding.steps[key] && !isCurrent ? <CheckIcon className="size-3.5" /> : index + 1}
                </span>
                <span className={cn(!isCurrent && 'max-sm:sr-only')}>{label}</span>
                {onboarding.steps[key] && <span className="sr-only"> (listo)</span>}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <Card><CardContent className="flex flex-col items-start gap-4">{children}</CardContent></Card>
);

const STEPS: Record<(typeof SETUP_STEPS)[number]['slug'], (me: Me) => Promise<Step>> = {
  consultorio: async ({ tenant }) => {
    const branch = activeBranches(await apiFetch<Branch[]>('/branches'))[0];
    return {
      title: 'Tu consultorio', description: 'Con esto configuramos tu agenda. Podrás agregar otras sucursales y consultorios después.',
      content: (
        <ClinicForm action={saveClinicStep.bind(null, branch.id, tenant.timezone)}
          initial={{ address: branch.address ?? '', phone: branch.phone ?? '', timezone: tenant.timezone }} />
      ),
    };
  },

  consulta: async () => {
    const [providers, specialties] = await Promise.all([apiFetch<Provider[]>('/providers'), apiFetch<{ name: string }[]>('/specialties')]);
    if (providers.length > 0) {
      return {
        title: 'Médicos', description: 'Ya puedes definir su horario de atención.',
        content: (
          <Note>
            <ul className="flex w-full flex-col divide-y">
              {providers.map((provider) => (
                <li key={provider.id} className="py-2 first:pt-0 last:pb-0">
                  <span className="font-medium">{doctorName(provider)}</span>
                  <span className="block text-muted-foreground">{provider.specialty} · Cédula {provider.licenseNumber}</span>
                </li>
              ))}
            </ul>
          </Note>
        ),
      };
    }
    return {
      title: '¿Das consulta?', description: 'Si atiendes pacientes, completa tu perfil. Si solo administras, sigue adelante: después podrás invitar a los médicos.',
      content: (
        <Card>
          <CardContent>
            <ProviderProfileForm action={createOwnProvider} specialties={specialties.map(({ name }) => name)} submitLabel="Guardar y continuar" />
          </CardContent>
        </Card>
      ),
      // Sin médico no hay de quién definir el horario
      skipLabel: 'No doy consulta', skipTo: 'servicios',
    };
  },

  horario: async ({ user }) => {
    const [providers, all] = await Promise.all([apiFetch<Provider[]>('/providers'), apiFetch<Branch[]>('/branches')]);
    const providerId = user.providerId ?? providers[0]?.id;
    if (!providerId) {
      return {
        title: 'Horario de atención', description: 'El horario es de cada médico.',
        content: (
          <Note>
            <p>Primero agrega tu perfil de médico, o invita a quien dará consulta.</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild><Link href={setupHref('consulta')}>Agregar mi perfil</Link></Button>
              <Button asChild variant="outline"><Link href="/configuracion/usuarios/nuevo">Invitar a un médico</Link></Button>
            </div>
          </Note>
        ),
      };
    }
    const branches = activeBranches(all);
    const provider = await apiFetch<ProviderDetail>(`/providers/${providerId}`);
    const isNew    = provider.schedule.length === 0;
    return {
      title: 'Horario de atención',
      description: isNew
        ? 'Te proponemos este horario; ajústalo al tuyo. Los pacientes solo se agendan dentro de él.'
        : `Horario de ${doctorName(provider)}. Los pacientes solo se agendan dentro de él.`,
      content: (
        <Card>
          <CardContent>
            <ScheduleEditor providerId={provider.id} schedule={isNew ? suggestedWeek(branches[0].id) : provider.schedule} suggested={isNew}
              branches={branches} showPlaces={usesPlaces(branches)} nextHref={setupHref('servicios')} />
          </CardContent>
        </Card>
      ),
    };
  },

  servicios: async () => {
    const [providers, services] = await Promise.all([apiFetch<Provider[]>('/providers'), apiFetch<Service[]>('/services')]);
    const active = services.filter(({ isActive }) => isActive);
    return {
      title: 'Servicios y precios', description: 'Lo que ofreces y cuánto cuesta. Se eligen al agendar y al cobrar.',
      content: (
        <div className="flex flex-col gap-4">
          {active.length > 0 && (
            <Note>
              <ul className="flex w-full flex-col divide-y">
                {active.map((service) => (
                  <li key={service.id} className="flex flex-wrap justify-between gap-x-4 py-2 first:pt-0 last:pb-0">
                    <span className="font-medium wrap-anywhere">{service.name}</span>
                    <span className="text-muted-foreground tabular-nums">{formatDuration(service.durationMinutes)} · {formatPrice(service.price)}</span>
                  </li>
                ))}
              </ul>
            </Note>
          )}
          {/* La llave vacía el formulario después de agregar uno */}
          <ServiceForm key={services.length} action={createServiceInSetup} submitLabel={active.length > 0 ? 'Agregar otro' : 'Agregar servicio'}
            initial={{
              name: active.length > 0 ? '' : 'Consulta', description: '', price: '',
              durationMinutes: String(providers[0]?.defaultDuration ?? 30), providerIds: providers.length === 1 ? [providers[0].id] : [],
            }}
            providers={providers.map((provider) => ({ id: provider.id, name: `${doctorName(provider)} · ${provider.specialty}` }))} />
        </div>
      ),
    };
  },

  privacidad: async () => {
    const [notice, branches] = await Promise.all([getPrivacyNotice(), apiFetch<Branch[]>('/branches')]);
    return {
      title: 'Aviso de privacidad', description: 'La ley te pide mostrarlo a tus pacientes. Lo publicamos con estos datos y una plantilla base; revísala con tu asesor legal.',
      content: (
        <PrivacyForm action={savePrivacyInSetup} initial={{
          legalName: notice.legalName ?? '', privacyEmail: notice.privacyEmail ?? '', privacyPhone: notice.privacyPhone ?? '',
          privacyAddress: notice.privacyAddress ?? activeBranches(branches)[0]?.address ?? '',
        }} />
      ),
    };
  },
};

/** Lunes a viernes, mañana y tarde. */
const suggestedWeek = (branchId: string): ScheduleInterval[] => [1, 2, 3, 4, 5].flatMap((dayOfWeek) => [
  { dayOfWeek, startTime: '09:00', endTime: '14:00', branchId, roomId: null },
  { dayOfWeek, startTime: '16:00', endTime: '19:00', branchId, roomId: null },
]);

/** Cierre: qué quedó listo y qué falta. */
function Finished({ me, onboarding }: { me: Me; onboarding: Onboarding }) {
  const pending = SETUP_STEPS.filter(({ key }) => !onboarding.steps[key]);
  return (
    <AuthShell className="max-w-lg">
      <h1 className="text-2xl leading-tight font-medium tracking-[-0.03em] text-balance sm:text-[28px]">
        {pending.length === 0 ? `${me.tenant.name} está listo` : 'Ya casi está listo'}
      </h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        {pending.length === 0
          ? 'Ya puedes registrar pacientes y agendar citas.'
          : 'Puedes empezar ahora. Lo que falta quedará en “Primeros pasos”, en tu inicio.'}
      </p>
      {pending.length > 0 && (
        <Note>
          <ul className="flex w-full flex-col divide-y">
            {pending.map(({ key, slug, task }) => (
              <li key={key} className="flex items-center justify-between gap-4 py-2 first:pt-0 last:pb-0">
                <span>{task}</span>
                <Button asChild variant="ghost" size="sm"><Link href={setupHref(slug)}>Completar</Link></Button>
              </li>
            ))}
          </ul>
        </Note>
      )}
      <form action={finishSetup} className="mt-6 flex flex-wrap gap-2">
        <Button type="submit">Ir a mi consultorio</Button>
        {!onboarding.hasTeam && <Button type="submit" name="destino" value="equipo" variant="outline">Invitar a mi equipo</Button>}
      </form>
    </AuthShell>
  );
}
