import { SignIn, SignUp } from '@clerk/nextjs';
import Link from 'next/link';

/**
 * Destino del enlace de invitación de Clerk (`redirectUrl` de la API). Clerk agrega `__clerk_ticket`
 * y `__clerk_status`: "sign_up" si el correo aún no tiene cuenta, "sign_in" si ya la tiene y
 * "complete" si ya aceptó. Los componentes de Clerk leen el ticket de la URL y aceptan la invitación.
 */
export default async function InvitationPage(props: PageProps<'/invitacion'>) {
  const { __clerk_status: status } = await props.searchParams;

  return (
    <main className="grid min-h-svh place-items-center p-4">
      {status === 'sign_in' ? (
        <SignIn routing="hash" forceRedirectUrl="/" />
      ) : status === 'complete' ? (
        <p className="text-center">Ya aceptaste la invitación. <Link href="/" className="text-primary hover:underline">Entrar a la clínica</Link></p>
      ) : (
        <SignUp routing="hash" forceRedirectUrl="/" />
      )}
    </main>
  );
}
