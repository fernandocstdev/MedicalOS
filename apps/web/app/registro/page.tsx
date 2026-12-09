import { currentUser } from '@clerk/nextjs/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
    <main className="grid min-h-svh place-items-center p-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Registra tu clínica</CardTitle>
          <CardDescription>
            Tendrás {config.trialDays} días de prueba gratis en el plan Starter. Después podrás invitar a tu equipo desde Configuración.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <SignupForm
            initial={{ firstName: user?.firstName ?? '', lastName: user?.lastName ?? '' }}
            accessCodeRequired={config.accessCodeRequired}
            portalHost={portalHost}
          />
          {clinics.length > 0 && (
            <p className="text-center text-sm text-muted-foreground">
              ¿Ya tienes una? <Link href="/cuenta" className="underline underline-offset-4">Ver tus clínicas</Link>
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
