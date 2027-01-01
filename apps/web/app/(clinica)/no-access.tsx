import { SignOutButton } from '@clerk/nextjs';
import { currentUser } from '@clerk/nextjs/server';
import Link from 'next/link';
import { AuthHeading, AuthShell } from '@/components/auth-shell';
import { Button } from '@/components/ui/button';

/**
 * Hay sesión, pero no da acceso a esta clínica: entró con otra cuenta, tiene activa otra de sus clínicas o la
 * desactivaron. Dice con qué cuenta está para que sepa cuál de las tres es.
 */
export async function NoAccess() {
  // Solo para mostrar el correo: si Clerk no responde, la salida sigue sirviendo
  const user  = await currentUser().catch(() => null);
  const email = user?.primaryEmailAddress?.emailAddress;

  return (
    <AuthShell>
      <div className="mx-auto w-full max-w-2xl lg:pt-[max(3.5rem,calc(50vh-22rem))]">
        <AuthHeading title="Tu cuenta no tiene acceso a esta clínica"
          description="Entra con la cuenta que usas aquí. Si ya es la correcta, pide a un administrador que revise tu acceso." />
        {email && (
          <p className="-mt-4 mb-8 text-sm">
            <span className="block text-muted-foreground">Entraste como</span>
            <span className="font-medium wrap-anywhere">{email}</span>
          </p>
        )}
        <SignOutButton redirectUrl="/sign-in"><Button size="lg">Cambiar de cuenta</Button></SignOutButton>
        {/* Elegirla la activa en la sesión; otra de la lista no serviría, porque la dirección sigue siendo la de esta */}
        <p className="mt-8 text-sm text-muted-foreground">
          ¿Usas esta cuenta en varias clínicas?{' '}
          <Link href="/seleccionar-clinica" className="font-medium text-primary hover:underline">Elige esta en tu lista</Link>
        </p>
      </div>
    </AuthShell>
  );
}
