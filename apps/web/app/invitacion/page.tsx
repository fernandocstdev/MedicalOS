import { SignIn, SignUp } from '@clerk/nextjs';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/components/auth-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { authAppearance } from '@/lib/clerk-theme';

export const metadata: Metadata = { title: 'Invitación · MedicalOS' };

/**
 * Destino del enlace de invitación de Clerk (`redirectUrl` de la API). Clerk agrega `__clerk_ticket`
 * y `__clerk_status`: "sign_up" si el correo aún no tiene cuenta, "sign_in" si ya la tiene y
 * "complete" si ya aceptó. Los componentes de Clerk leen el ticket de la URL y aceptan la invitación.
 */
export default async function InvitationPage(props: PageProps<'/invitacion'>) {
  const { __clerk_status: status } = await props.searchParams;

  return (
    <AuthShell>
      {status === 'sign_in' ? (
        <SignIn routing="hash" appearance={authAppearance} forceRedirectUrl="/" />
      ) : status === 'complete' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-[22px] tracking-tight"><h1>Ya aceptaste la invitación</h1></CardTitle>
            <CardDescription>Tu cuenta tiene acceso a la clínica.</CardDescription>
          </CardHeader>
          <CardContent><Button asChild className="w-full"><Link href="/">Entrar a la clínica</Link></Button></CardContent>
        </Card>
      ) : (
        <SignUp routing="hash" appearance={authAppearance} forceRedirectUrl="/" />
      )}
    </AuthShell>
  );
}
