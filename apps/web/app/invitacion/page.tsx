import { SignIn, SignUp } from '@clerk/nextjs';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthHeading, AuthShell } from '@/components/auth-shell';
import { SignedInFallback } from '@/components/signed-in-fallback';
import { Button } from '@/components/ui/button';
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
        <div className="mx-auto w-full max-w-2xl lg:pt-[max(3.5rem,calc(50vh-22rem))]">
          <AuthHeading title="Ya aceptaste la invitación" description="Tu cuenta tiene acceso a la clínica." />
          <Button asChild size="lg"><Link href="/">Entrar a la clínica</Link></Button>
        </div>
      ) : (
        <SignUp routing="hash" appearance={authAppearance} forceRedirectUrl="/" />
      )}
      {status !== 'complete' && <SignedInFallback />}
    </AuthShell>
  );
}
