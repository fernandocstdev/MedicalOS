import { SignOutButton } from '@clerk/nextjs';
import { ArrowRightIcon } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthHeading, AuthShell } from '@/components/auth-shell';
import { Button } from '@/components/ui/button';
import { accountFetch, isRootPortal } from '@/lib/api-client';
import type { AccountClinic } from '@/lib/account';

export const metadata = { title: 'Tus clínicas · MedicalOS' };

/** Portal raíz: las clínicas de la cuenta. Sin ninguna, directo a registrar la primera. */
export default async function AccountPage() {
  if (!(await isRootPortal())) redirect('/');
  const clinics = await accountFetch<AccountClinic[]>('/account/clinics');
  if (clinics.length === 0) redirect('/registro');

  return (
    <AuthShell>
      <div className="mx-auto w-full max-w-2xl lg:pt-[max(3.5rem,calc(50vh-22rem))]">
        <AuthHeading title="Tus clínicas" description="Elige a cuál quieres entrar." />
        <ul className="flex flex-col divide-y border-y">
          {clinics.map((clinic) => (
            <li key={clinic.slug}>
              <a href={clinic.url}
                className="-mx-3 flex items-center gap-4 rounded-lg px-3 py-4 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                <span className="min-w-0 flex-1 wrap-anywhere">
                  <span className="block font-medium">{clinic.name}</span>
                  <span className="block text-sm text-muted-foreground">{new URL(clinic.url).host}</span>
                </span>
                <ArrowRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              </a>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-2">
          <SignOutButton><Button variant="ghost" className="-ml-4">Cerrar sesión</Button></SignOutButton>
          <Button variant="outline" asChild><Link href="/registro">Registrar otra clínica</Link></Button>
        </div>
      </div>
    </AuthShell>
  );
}
