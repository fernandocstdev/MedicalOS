import { SignOutButton } from '@clerk/nextjs';
import { ChevronRightIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthHeading, AuthShell } from '@/components/auth-shell';
import { Button } from '@/components/ui/button';
import { accountFetch, isRootPortal } from '@/lib/api-client';
import type { AccountClinic } from '@/lib/account';

export const metadata = { title: 'Tus clínicas · MedicalOS' };

/** `Clínica Demo` → `CD` */
const clinicInitials = (name: string) => name.split(/\s+/).slice(0, 2).map((word) => [...word][0] ?? '').join('').toUpperCase();

/** Portal raíz: las clínicas de la cuenta. Sin ninguna, directo a registrar la primera. */
export default async function AccountPage() {
  if (!(await isRootPortal())) redirect('/');
  const clinics = await accountFetch<AccountClinic[]>('/account/clinics');
  if (clinics.length === 0) redirect('/registro');

  return (
    <AuthShell size="list">
      <AuthHeading title="Tus clínicas" description="Elige a cuál quieres entrar." />
      <ul className="flex flex-col gap-0.5 border-y py-2.5">
        {clinics.map((clinic) => (
          <li key={clinic.slug}>
            <a href={clinic.url}
              className="-mx-2.5 flex items-center gap-3 rounded-xl p-2.5 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
              <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary font-medium text-muted-foreground">{clinicInitials(clinic.name)}</span>
              <span className="min-w-0 flex-1 wrap-anywhere">
                <span className="block font-medium">{clinic.name}</span>
                <span className="block text-xs text-muted-foreground">{new URL(clinic.url).host}</span>
              </span>
              <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
            </a>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" asChild><Link href="/registro"><PlusIcon data-icon="inline-start" aria-hidden strokeWidth={1.75} />Registrar otra clínica</Link></Button>
        <SignOutButton redirectUrl="/sign-in"><Button variant="ghost" className="-mr-3.5">Cerrar sesión</Button></SignOutButton>
      </div>
    </AuthShell>
  );
}
