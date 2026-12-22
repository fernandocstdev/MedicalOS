import { currentUser } from '@clerk/nextjs/server';
import { HospitalIcon } from 'lucide-react';
import { redirect } from 'next/navigation';
import { OnboardingShell, StepHeading, StepNav } from '@/components/onboarding-shell';
import { accountFetch, isRootPortal } from '@/lib/api-client';
import type { AccountClinic, SignupConfig } from '@/lib/account';
import { SignupForm } from './signup-form';

export const metadata = { title: 'Registra tu clínica · MedicalOS' };

/** Portal raíz: registrar una clínica nueva; quien la registra queda como su administrador. */
export default async function SignupPage() {
  if (!(await isRootPortal())) redirect('/');
  const [config, clinics, user] = await Promise.all([
    accountFetch<SignupConfig>('/account/signup-config'),
    accountFetch<AccountClinic[]>('/account/clinics'),
    currentUser(),
  ]);
  const portalHost = new URL(process.env.APP_URL ?? 'http://localhost:3000').host;

  return (
    <OnboardingShell rail={<Included trialDays={config.trialDays} />}>
      <StepHeading icon={HospitalIcon} title="Registra tu clínica"
        description={`Tendrás ${config.trialDays} días de prueba gratis, sin registrar una tarjeta. Quedarás como administrador de la clínica.`} />
      <SignupForm
        initial={{ firstName: user?.firstName ?? '', lastName: user?.lastName ?? '' }}
        accessCodeRequired={config.accessCodeRequired}
        portalHost={portalHost}
        nav={clinics.length > 0 && <StepNav backHref="/cuenta" backLabel="Ver tus clínicas" />}
      />
    </OnboardingShell>
  );
}

/** Qué incluye y qué sigue; en tablet y móvil no se muestra: lo esencial ya está en la descripción. */
function Included({ trialDays }: { trialDays: number }) {
  const items = [
    { title: `${trialDays} días de prueba`, text: 'Gratis y sin registrar una tarjeta. Eliges tu plan después.' },
    { title: 'Configuración guiada',        text: 'Consultorio, médico, horario, servicios y aviso de privacidad. Puedes saltar cualquier paso.' },
    { title: 'Tu equipo, cuando quieras',   text: 'Invita a médicos y recepción desde Configuración.' },
  ];
  return (
    <dl className="px-2.5 max-lg:hidden">
      {items.map(({ title, text }) => (
        <div key={title} className="border-b border-dotted border-sidebar-branch py-5 first:pt-0 last:border-b-0">
          <dt className="font-medium">{title}</dt>
          <dd className="mt-1 text-pretty text-muted-foreground">{text}</dd>
        </div>
      ))}
    </dl>
  );
}
