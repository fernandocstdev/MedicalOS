import { SignOutButton } from '@clerk/nextjs';
import { auth } from '@clerk/nextjs/server';
import { ChevronRightIcon, LogOutIcon, StethoscopeIcon, UserPlusIcon } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { AuthHeading } from '@/components/auth-shell';
import { LinkRow, LinkRows } from '@/components/option-card';
import { StepActions, StepNav } from '@/components/step-actions';
import { Button } from '@/components/ui/button';
import { doctorName, suggestedWeek, type SpecialtyOption, type Provider, type ProviderDetail } from '@/lib/agenda';
import { ApiError, apiFetch, isRootPortal } from '@/lib/api-client';
import { activeBranches, usesPlaces, type Branch } from '@/lib/branches';
import { SETUP_STEPS, setupHref, type Onboarding, type SetupSlug } from '@/lib/onboarding';
import { getPrivacyNotice } from '@/lib/privacy-notice';
import { formatDuration, formatPrice, type Service } from '@/lib/services';
import { getMe, type Me } from '@/lib/session';
import { createOwnProvider } from '../(clinica)/agenda/medicos/actions';
import { ProviderProfileForm } from '../(clinica)/agenda/medicos/provider-profile-form';
import { savePrivacyInSetup } from '../(clinica)/configuracion/(clinica-admin)/aviso-de-privacidad/actions';
import { PrivacyForm } from '../(clinica)/configuracion/(clinica-admin)/aviso-de-privacidad/privacy-form';
import { createServiceInSetup } from '../(clinica)/configuracion/(clinica-admin)/servicios/actions';
import { ServiceForm } from '../(clinica)/configuracion/(clinica-admin)/servicios/service-form';
import { finishSetup, saveClinicStep } from './actions';
import { ClinicForm } from './clinic-form';
import { ConsultChoice } from './consult-choice';
import type { PreviewData } from './setup-preview';
import { SetupSchedule, SetupScreen } from './setup-screen';
import { SetupSteps } from './setup-steps';

export const metadata = { title: 'Configura tu consultorio · MedicalOS' };

interface Step {
  title:       string;
  description: string;
  /** Incluye al pie su fila de botones (`StepActions`) */
  content:     ReactNode;
  /** Dónde se va a ver lo que se escribe */
  preview:     PreviewData;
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
    // La llave vacía lo que se estaba escribiendo al cambiar de paso o agregar un servicio
    <SetupScreen key={step.preview.kind === 'services' ? `${current}-${step.preview.services.length}` : current} preview={step.preview} action={(
      <>
        {onboarding.completed
          // Ya no hay nada que guardar. `<a>` y no `Link`: la carga completa renueva la sesión si venció mientras tanto
          ? <Button asChild variant="ghost"><a href="/">Volver al inicio</a></Button>
          : <form action={finishSetup}><Button type="submit" variant="ghost">Terminar después<ChevronRightIcon data-icon="inline-end" aria-hidden strokeWidth={1.75} /></Button></form>}
        <SignOut />
      </>
    )}>
      <SetupSteps current={key} onboarding={onboarding} />
      <AuthHeading title={step.title} description={step.description} />
      {step.content}
    </SetupScreen>
  );
}

/** En móvil, solo el ícono. */
const SignOut = () => (
  <SignOutButton redirectUrl="/sign-in">
    <Button variant="ghost"><LogOutIcon aria-hidden strokeWidth={1.75} /><span className="max-sm:sr-only">Cerrar sesión</span></Button>
  </SignOutButton>
);

/** Lo que ya se capturó en un paso. */
const DoneList = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y border-y">{children}</ul>
);

/** Pie de un paso que ya no necesita guardar nada. */
const Continue = ({ back, next }: StepLinks) => (
  <StepActions nav={<StepNav backHref={back} />}><Button asChild><Link href={next}>Continuar</Link></Button></StepActions>
);

/** Quién firma las recetas en la vista previa: la persona, si da consulta; si no, el primer médico. */
const signer = ({ user }: Me, providers: Provider[]) => providers.find(({ id }) => id === user.providerId) ?? providers[0] ?? null;

const letterhead = ({ tenant }: Me, branch: Branch, doctor: Pick<Provider, 'firstName' | 'lastName'> & Partial<Provider> | null): PreviewData => ({
  kind: 'letterhead', clinicName: tenant.name, doctor: doctor && doctorName(doctor),
  values: {
    address: branch.address ?? '', phone: branch.phone ?? '',
    specialty: doctor?.specialty ?? '', licenseNumber: doctor?.licenseNumber ?? '', degreeInstitution: doctor?.degreeInstitution ?? '',
  },
});

const STEPS: Record<(typeof SETUP_STEPS)[number]['slug'], (me: Me, links: StepLinks) => Promise<Step>> = {
  consultorio: async (me, { next }) => {
    const { tenant } = me;
    const [branches, providers] = await Promise.all([apiFetch<Branch[]>('/branches'), apiFetch<Provider[]>('/providers')]);
    const branch = activeBranches(branches)[0];
    return {
      title: 'Tu consultorio', description: 'Con esto configuramos tu agenda. Podrás agregar otras sucursales y consultorios después.',
      preview: letterhead(me, branch, signer(me, providers)),
      content: (
        <ClinicForm action={saveClinicStep.bind(null, branch.id, tenant.timezone)}
          initial={{ address: branch.address ?? '', phone: branch.phone ?? '', timezone: tenant.timezone }}
          nav={<StepNav skipHref={next} />} />
      ),
    };
  },

  consulta: async (me, { back = setupHref('consultorio'), next }) => {
    const [providers, specialties, branches] = await Promise.all([
      apiFetch<Provider[]>('/providers'), apiFetch<SpecialtyOption[]>('/specialties'), apiFetch<Branch[]>('/branches'),
    ]);
    const branch = activeBranches(branches)[0];
    if (providers.length > 0) {
      return {
        title: 'Médicos', description: 'Ya puedes definir su horario de atención.',
        preview: letterhead(me, branch, signer(me, providers)),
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
      preview: letterhead(me, branch, me.user),
      content: (
        <ConsultChoice backHref={back} nextHref={skipHref}>
          <ProviderProfileForm action={createOwnProvider} specialties={specialties} submitLabel="Guardar y continuar"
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
        preview: { kind: 'week', week: [] },
        content: (
          <div className="flex flex-col gap-5">
            <LinkRows>
              <LinkRow href={setupHref('consulta')} lead={<StethoscopeIcon aria-hidden strokeWidth={1.75} />} title="Agregar mi perfil" description="Si tú das consulta." />
              <LinkRow href="/configuracion/usuarios/nuevo" lead={<UserPlusIcon aria-hidden strokeWidth={1.75} />} title="Invitar a un médico" description="Si alguien más dará consulta." />
            </LinkRows>
            <StepActions nav={<StepNav backHref={back} skipHref={next} />} />
          </div>
        ),
      };
    }
    const branches = activeBranches(all);
    const provider = await apiFetch<ProviderDetail>(`/providers/${providerId}`);
    const isNew    = provider.schedule.length === 0;
    const schedule = isNew ? suggestedWeek(branches[0].id) : provider.schedule;
    return {
      title: 'Horario de atención',
      description: isNew
        ? 'Te proponemos este horario; ajústalo al tuyo. Los pacientes solo se agendan dentro de él.'
        : `Horario de ${doctorName(provider)}. Los pacientes solo se agendan dentro de él.`,
      preview: { kind: 'week', week: schedule },
      content: (
        <SetupSchedule providerId={provider.id} schedule={schedule} suggested={isNew}
          branches={branches} showPlaces={usesPlaces(branches)} nextHref={next} nav={<StepNav backHref={back} skipHref={next} />} />
      ),
    };
  },

  servicios: async (_me, { back, next }) => {
    const [providers, services] = await Promise.all([apiFetch<Provider[]>('/providers'), apiFetch<Service[]>('/services')]);
    const active = services.filter(({ isActive }) => isActive);
    const initial = {
      name: active.length > 0 ? '' : 'Consulta', description: '', price: '', durationMinutes: String(providers[0]?.defaultDuration ?? 30),
    };
    return {
      title: 'Servicios y precios', description: 'Lo que ofreces y cuánto cuesta. Se eligen al agendar y al cobrar.',
      preview: { kind: 'services', services: active.map(({ id, name, durationMinutes, price }) => ({ id, name, durationMinutes, price })), values: initial },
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
          <ServiceForm action={createServiceInSetup} submitLabel={active.length > 0 ? 'Agregar otro' : 'Agregar servicio'}
            submitVariant={active.length > 0 ? 'outline' : 'default'} nav={active.length > 0 ? undefined : <StepNav backHref={back} skipHref={next} />}
            initial={{ ...initial, providerIds: providers.length === 1 ? [providers[0].id] : [] }}
            providers={providers.map((provider) => ({ id: provider.id, name: `${doctorName(provider)} · ${provider.specialty}` }))} />
          {active.length > 0 && <Continue back={back} next={next} />}
        </div>
      ),
    };
  },

  privacidad: async ({ tenant }, { back, next }) => {
    const [notice, branches] = await Promise.all([getPrivacyNotice(), apiFetch<Branch[]>('/branches')]);
    const initial = {
      legalName: notice.legalName ?? '', privacyEmail: notice.privacyEmail ?? '', privacyPhone: notice.privacyPhone ?? '',
      privacyAddress: notice.privacyAddress ?? activeBranches(branches)[0]?.address ?? '',
    };
    return {
      title: 'Aviso de privacidad', description: 'La ley te pide mostrarlo a tus pacientes. Lo publicamos con estos datos y una plantilla base; revísala con tu asesor legal.',
      preview: { kind: 'notice', clinicName: tenant.name, values: initial },
      content: <PrivacyForm action={savePrivacyInSetup} nav={<StepNav backHref={back} skipHref={next} />} initial={initial} />,
    };
  },
};

/** Cierre: qué quedó listo y qué falta. */
function Finished({ me: { tenant, user }, onboarding }: { me: Me; onboarding: Onboarding }) {
  const ready = SETUP_STEPS.every(({ key }) => onboarding.steps[key]);
  const host  = `${tenant.slug}.${new URL(process.env.APP_URL ?? 'http://localhost:3000').host}`;
  return (
    <SetupScreen preview={{ kind: 'clinic', name: tenant.name, host, firstName: user.firstName }} action={<SignOut />}>
      <SetupSteps onboarding={onboarding} />
      <AuthHeading done={ready} title={ready ? `Todo listo en ${tenant.name}` : 'Ya casi terminas'}
        description={ready
          ? 'Ya puedes registrar pacientes y agendar citas.'
          : 'Puedes empezar ahora. Lo que falta quedará en “Primeros pasos”, en tu inicio.'} />
      {!ready && (
        <LinkRows label="Lo que falta">
          {SETUP_STEPS.map(({ key, slug, label, task }, index) => !onboarding.steps[key] && (
            <LinkRow key={key} href={setupHref(slug)} title={label} description={task}
              lead={<span aria-hidden className="flex size-5.5 shrink-0 items-center justify-center rounded-full border border-input text-xs font-medium">{index + 1}</span>} />
          ))}
        </LinkRows>
      )}
      <form action={finishSetup} className="mt-5 flex flex-wrap justify-end gap-2">
        {!onboarding.hasTeam && <Button type="submit" name="destino" value="equipo" variant="outline">Invitar a mi equipo</Button>}
        <Button type="submit">Ir a mi consultorio</Button>
      </form>
    </SetupScreen>
  );
}
