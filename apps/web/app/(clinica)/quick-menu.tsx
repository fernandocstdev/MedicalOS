'use client';

import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { DropdownMenu } from 'radix-ui';
import type { ReactNode } from 'react';

const BUTTON = 'inline-flex h-8 pointer-coarse:h-11 items-center gap-2 rounded-full bg-foreground px-3.5 text-sm font-medium text-background transition-colors duration-150 outline-none hover:bg-foreground/85 focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-4';

/** El botón principal del inicio: un solo "Nuevo" con las acciones rápidas del rol, o la acción misma si es una. */
export function QuickMenu({ actions }: { actions: { href: string; label: string; icon: ReactNode }[] }) {
  if (actions.length === 1) return <Link href={actions[0].href} className={BUTTON}>{actions[0].icon}{actions[0].label}</Link>;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={BUTTON}>
        <PlusIcon aria-hidden strokeWidth={1.75} /> Nuevo
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-50 min-w-48 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-sm">
          {actions.map(({ href, label, icon }) => (
            <DropdownMenu.Item key={href} asChild>
              <Link href={href} className="flex min-h-9 pointer-coarse:min-h-11 items-center gap-2.5 rounded-lg px-2.5 text-sm outline-none data-highlighted:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground">{icon}{label}</Link>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
