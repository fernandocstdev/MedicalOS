'use client';

import { useSearchParams } from 'next/navigation';
import { Tabs } from 'radix-ui';
import type { ReactNode } from 'react';

export interface RecordTab { id: string; label: string; content: ReactNode }

/**
 * Apartados de la ficha o de un historial. Todo llega de una vez: cambiar de apartado no vuelve a leer el expediente (cada lectura queda en la
 * bitácora) ni pierde lo que se estaba capturando. El elegido va en la dirección, para volver a él.
 */
export function RecordTabs({ tabs, label = 'Apartados de la ficha' }: { tabs: RecordTab[]; label?: string }) {
  const params = useSearchParams();
  const value  = (tabs.find(({ id }) => id === params.get('vista')) ?? tabs[0]).id;
  const select = (id: string) => {
    const next = new URLSearchParams(window.location.search);
    if (id === tabs[0].id) next.delete('vista'); else next.set('vista', id);
    window.history.replaceState(null, '', `${window.location.pathname}${next.size > 0 ? `?${next}` : ''}`);
  };
  return (
    <Tabs.Root value={value} onValueChange={select} className="flex min-w-0 flex-col gap-6.5">
      <Tabs.List aria-label={label} className="flex w-fit max-w-full gap-0.5 rounded-lg bg-secondary p-0.5">
        {tabs.map(({ id, label }) => (
          <Tabs.Trigger key={id} value={id}
            className="h-7 rounded-md px-4 font-medium text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs dark:data-[state=active]:bg-input pointer-coarse:h-9">
            {label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {tabs.map(({ id, content }) => (
        <Tabs.Content key={id} value={id} forceMount className="flex min-w-0 flex-col gap-6.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-panel data-[state=inactive]:hidden">
          {content}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
