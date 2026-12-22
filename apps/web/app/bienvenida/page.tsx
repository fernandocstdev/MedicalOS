import { auth } from '@clerk/nextjs/server';
import { CircleCheckIcon, ListChecksIcon, StethoscopeIcon, UserPlusIcon } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { OnboardingShell, StepActions, StepHeading, StepNav } from '@/components/onboarding-shell';
import { LinkCard } from '@/components/option-card';
import { Button } from '@/components/ui/button';
import { doctorName, type Provider, type ProviderDetail, type ScheduleInterval } from '@/lib/agenda';
import { ApiError, apiFetch, isRootPortal } from '@/lib/api-client';
import { activeBranches, usesPlaces, type Branch } from '@/lib/branches';
import { SETUP_STEPS, setupHref, type Onboarding, type SetupSlug } from '@/lib/onboarding';
import { getPrivacyNotice } from '@/lib/privacy-notice';
import { formatDuration, formatPrice, type Service } from '@/lib/services';
import { getMe, type Me } from '@/lib/session';
import { createOwnProvider } from '../(clinica)/agenda/medicos/actions';
import { ScheduleEditor } from '../(clinica)/agenda/medicos/[id]/schedule-editor';
import { ProviderProfileForm } from '../(clinica)/agenda/medicos/provider-profile-form';
import { savePrivacyInSetup } from '../(clinica)/configuracion/(clinica-admin)/aviso-de-privacidad/actions';
import { PrivacyForm } from '../(clinica)/configuracion/(clinica-admin)/aviso-de-privacidad/privacy-form';
import { createServiceInSetup } from '../(clinica)/configuracion/(clinica-admin)/servicios/actions';
import { ServiceForm } from '../(clinica)/configuracion/(clinica-admin)/servicios/service-form';
import { finishSetup, saveClinicStep } from './actions';
import { ClinicForm } from './clinic-form';
import { ConsultChoice } from './consult-choice';
import { SetupRail, STEP_ICONS } from './setup-rail';

export const metadata = { title: 'Configura tu consultorio · MedicalOS' };

interface Step {
  title:       string;
  description: string;
  /** Incluye al pie su fila de botones (`StepActions`) */
  content:     ReactNode;
}

/** Direcciones para moverse desde un paso; el primero no tiene anterior. */
interface StepLinks { back?: string; next: string }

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
  const { key } = SETUP_STEPS[index];
  const step = await STEPS[current](me, { back: index > 0 ? setupHref(slugs[index - 1]) : undefined, next: setupHref(slugs[index + 1]) });

  return (
    <OnboardingShell
      rail={<SetupRail tenantName={me.tenant.name} current={key} onboarding={onboarding} />}
      action={onboarding.completed
        // Ya no hay nada que guardar. `<a>` y no `Link`: la carga completa renueva la sesión si venció mientras tanto
        ? <Button asChild variant="ghost"><a href="/">Volver al inicio</a></Button>
        : <form action={finishSetup}><Button type="submit" variant="ghost">Terminar después</Button></form>}
    >
      <StepHeading icon={STEP_ICONS[key]} title={step.title} description={step.description} />
      {step.content}
    </OnboardingShell>
  );
}

/** Lo que ya se capturó en un paso. */
const DoneList = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y rounded-xl border bg-card px-4 text-sm">{children}</ul>
);

/** Pie de un paso que ya no necesita guardar nada. */
const Continue = ({ back, next }: StepLinks) => (
  <StepActions nav={<StepNav backHref={back} />}><Button asChild><Link href={next}>Continuar</Link></Button></StepActions>
);

const STEPS: Record<(typeof SETUP_STEPS)[number]['slug'], (me: Me, links: StepLinks) => Promise<Step>> = {
  consultorio: async ({ tenant }, { next }) => {
    const branch = activeBranches(await apiFetch<Branch[]>('/branches'))[0];
    return {
      title: 'Tu consultorio', description: 'Con esto configuramos tu agenda. Podrás agregar otras sucursales y consultorios después.',
      content: (
        <ClinicForm action={saveClinicStep.bind(null, branch.id, tenant.timezone)}
          initial={{ address: branch.address ?? '', phone: branch.phone ?? '', timezone: tenant.timezone }}
          nav={<StepNav skipHref={next} />} />
      ),
    };
  },

  consulta: async (_me, { back = setupHref('consultorio'), next }) => {
    const [providers, specialties] = await Promise.all([apiFetch<Provider[]>('/providers'), apiFetch<{ name: string }[]>('/specialties')]);
    if (providers.length > 0) {
      return {
        title: 'Médicos', description: 'Ya puedes definir su horario de atención.',
        content: (
          <div className="flex flex-col gap-5">
            <DoneList>
              {providers.map((provider) => (
                <li key={provider.id} className="py-3 wrap-anywhere">
                  <span className="font-medium">{doctorName(provider)}</span>
                  <span className="block text-muted-foreground">{provider.specialty} · Cédula {provider.licenseNumber}</span>
                </li>
              ))}
            </DoneList>
            <Continue back={back} next={next} />
          </div>
        ),
      };
    }
    // Sin médico no hay de quién definir el horario
    const skipHref = setupHref('servicios');
    return {
      title: '¿Das consulta?', description: 'Con tu perfil abrimos tu agenda y tus datos salen en recetas y constancias.',
      content: (
        <ConsultChoice backHref={back} nextHref={skipHref}>
          <ProviderProfileForm action={createOwnProvider} specialties={specialties.map(({ name }) => name)} submitLabel="Guardar y continuar"
            nav={<StepNav backHref={back} skipHref={skipHref} />} />
        </ConsultChoice>
      ),
    };
  },

  horario: async ({ user }, { back, next }) => {
    const [providers, all] = await Promise.all([apiFetch<Provider[]>('/providers'), apiFetch<Branch[]>('/branches')]);
    const providerId = user.providerId ?? providers[0]?.id;
    if (!providerId) {
      return {
        title: 'Horario de atención', description: 'El horario es de cada médico: primero agrega tu perfil o invita a quien dará consulta.',
        content: (
          <div className="flex flex-col gap-5">
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
              <LinkCard href={setupHref('consulta')} icon={StethoscopeIcon} title="Agregar mi perfil" description="Si tú das consulta." />
              <LinkCard href="/configuracion/usuarios/nuevo" icon={UserPlusIcon} title="Invitar a un médico" description="Si alguien más dará consulta." />
            </div>
            <StepActions nav={<StepNav backHref={back} skipHref={next} />} />
          </div>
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
        <ScheduleEditor providerId={provider.id} schedule={isNew ? suggestedWeek(branches[0].id) : provider.schedule} suggested={isNew}
          branches={branches} showPlaces={usesPlaces(branches)} nextHref={next} nav={<StepNav backHref={back} skipHref={next} />} />
      ),
    };
  },

  servicios: async (_me, { back, next }) => {
    const [providers, services] = await Promise.all([apiFetch<Provider[]>('/providers'), apiFetch<Service[]>('/services')]);
    const active = services.filter(({ isActive }) => isActive);
    return {
      title: 'Servicios y precios', description: 'Lo que ofreces y cuánto cuesta. Se eligen al agendar y al cobrar.',
      content: (
        <div className="flex flex-col gap-5">
          {active.length > 0 && (
            <DoneList>
              {active.map((service) => (
                <li key={service.id} className="flex flex-wrap justify-between gap-x-4 py-3">
                  <span className="font-medium wrap-anywhere">{service.name}</span>
                  <span className="text-muted-foreground tabular-nums">{formatDuration(service.durationMinutes)} · {formatPrice(service.price)}</span>
                </li>
              ))}
            </DoneList>
          )}
          {/* La llave vacía el formulario después de agregar uno */}
          <ServiceForm key={services.length} action={createServiceInSetup} submitLabel={active.length > 0 ? 'Agregar otro' : 'Agregar servicio'}
            submitVariant={active.length > 0 ? 'outline' : 'default'} nav={active.length > 0 ? undefined : <StepNav backHref={back} skipHref={next} />}
            initial={{
              name: active.length > 0 ? '' : 'Consulta', description: '', price: '',
              durationMinutes: String(providers[0]?.defaultDuration ?? 30), providerIds: providers.length === 1 ? [providers[0].id] : [],
            }}
            providers={providers.map((provider) => ({ id: provider.id, name: `${doctorName(provider)} · ${provider.specialty}` }))} />
          {active.length > 0 && <Continue back={back} next={next} />}
        </div>
      ),
    };
  },

  privacidad: async (_me, { back, next }) => {
    const [notice, branches] = await Promise.all([getPrivacyNotice(), apiFetch<Branch[]>('/branches')]);
    return {
      title: 'Aviso de privacidad', description: 'La ley te pide mostrarlo a tus pacientes. Lo publicamos con estos datos y una plantilla base; revísala con tu asesor legal.',
      content: (
        <PrivacyForm action={savePrivacyInSetup} nav={<StepNav backHref={back} skipHref={next} />} initial={{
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
  const ready   = pending.length === 0;
  return (
    <OnboardingShell rail={<SetupRail tenantName={me.tenant.name} onboarding={onboarding} />}>
      <StepHeading icon={ready ? CircleCheckIcon : ListChecksIcon}
        title={ready ? `${me.tenant.name} está listo` : 'Ya casi está listo'}
        description={ready
          ? 'Ya puedes registrar pacientes y agendar citas.'
          : 'Puedes empezar ahora. Lo que falta quedará en “Primeros pasos”, en tu inicio.'} />
      {!ready && (
        <ul aria-label="Lo que falta" className="mb-5 grid gap-3 sm:grid-cols-2 sm:gap-4">
          {pending.map(({ key, slug, label, task }) => (
            <li key={key}><LinkCard href={setupHref(slug)} icon={STEP_ICONS[key]} title={label} description={task} /></li>
          ))}
        </ul>
      )}
      <form action={finishSetup}>
        <StepActions>
          {!onboarding.hasTeam && <Button type="submit" name="destino" value="equipo" variant="outline">Invitar a mi equipo</Button>}
          <Button type="submit">Ir a mi consultorio</Button>
        </StepActions>
      </form>
    </OnboardingShell>
  );
}
