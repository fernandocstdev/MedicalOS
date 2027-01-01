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
      <AuthHeading title="Tu cuenta no tiene acceso a esta clínica"
        description="Entra con la cuenta que usas aquí. Si ya es la correcta, pide a un administrador que revise tu acceso." />
      {email && (
        <p className="mb-6 rounded-xl bg-muted px-4 py-3">
          <span className="block text-xs text-muted-foreground">Entraste como</span>
          <span className="font-medium wrap-anywhere">{email}</span>
        </p>
      )}
      <SignOutButton redirectUrl="/sign-in"><Button size="lg" className="w-full">Cambiar de cuenta</Button></SignOutButton>
      {/* Elegirla la activa en la sesión; otra de la lista no serviría, porque la dirección sigue siendo la de esta */}
      <p className="mt-5 text-muted-foreground">
        ¿Usas esta cuenta en varias clínicas?{' '}
        <Link href="/seleccionar-clinica" className="font-medium text-foreground hover:underline">Elige esta en tu lista</Link>
      </p>
    </AuthShell>
  );
}
