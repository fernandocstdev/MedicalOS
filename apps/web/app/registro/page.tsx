import { currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { accountFetch, isRootPortal } from '@/lib/api-client';
import type { AccountClinic, SignupConfig } from '@/lib/account';
import { SignupScreen } from './signup-screen';

export const metadata = { title: 'Registra tu clínica · MedicalOS' };

/** Portal raíz: registrar una clínica nueva; quien la registra queda como su administrador. */
export default async function SignupPage() {
  if (!(await isRootPortal())) redirect('/');
  const [config, clinics, user] = await Promise.all([
    accountFetch<SignupConfig>('/account/signup-config'),
    accountFetch<AccountClinic[]>('/account/clinics'),
    currentUser(),
  ]);

  return (
    <SignupScreen
      initial={{ firstName: user?.firstName ?? '', lastName: user?.lastName ?? '' }}
      trialDays={config.trialDays}
      accessCodeRequired={config.accessCodeRequired}
      portalHost={new URL(process.env.APP_URL ?? 'http://localhost:3000').host}
      hasClinics={clinics.length > 0}
    />
  );
}
