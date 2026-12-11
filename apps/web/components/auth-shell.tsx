import type { ReactNode } from 'react';
import { LogoMark } from '@/components/logo';
import { cn } from '@/lib/utils';

/** Marco de las pantallas de acceso (entrar, crear cuenta, invitación, clínicas): la marca arriba y una columna al centro. */
export function AuthShell({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center px-4 py-10 sm:justify-center sm:py-16">
      <p className="mb-8 flex items-center gap-2.5 text-lg font-semibold tracking-tight"><LogoMark />MedicalOS</p>
      <div className={cn('flex w-full max-w-[25rem] flex-col', className)}>{children}</div>
    </main>
  );
}
