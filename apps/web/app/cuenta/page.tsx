import { SignOutButton } from '@clerk/nextjs';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { accountFetch, isRootPortal } from '@/lib/api-client';
import type { AccountClinic } from '@/lib/account';

export const metadata = { title: 'Tus clínicas · MedicalOS' };

/** Portal raíz: las clínicas de la cuenta. Sin ninguna, directo a registrar la primera. */
export default async function AccountPage() {
  if (!(await isRootPortal())) redirect('/');
  const clinics = await accountFetch<AccountClinic[]>('/account/clinics');
  if (clinics.length === 0) redirect('/registro');

  return (
    <main className="grid min-h-svh place-items-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Tus clínicas</CardTitle>
          <CardDescription>Elige a cuál quieres entrar.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col gap-2">
            {clinics.map((clinic) => (
              <li key={clinic.slug}>
                <a href={clinic.url}
                  className="flex flex-col rounded-lg border px-4 py-3 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
                  <span className="font-medium">{clinic.name}</span>
                  <span className="text-sm text-muted-foreground">{new URL(clinic.url).host}</span>
                </a>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-2">
            <SignOutButton><Button variant="ghost">Cerrar sesión</Button></SignOutButton>
            <Button variant="outline" asChild><Link href="/registro">Registrar otra clínica</Link></Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
