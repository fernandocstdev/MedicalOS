'use client';

import { DownloadIcon } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { Button } from '@/components/ui/button';

const ITEM = 'flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 text-sm outline-none data-highlighted:bg-muted pointer-coarse:min-h-11';

/** Qué se puede llevar del reporte. `excel`: enlace al reporte completo; `payments`: a los pagos en CSV, solo en Ingresos. */
export function DownloadMenu({ excel, payments }: { excel: string; payments?: string }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild><Button type="button" variant="outline"><DownloadIcon data-icon="inline-start" strokeWidth={1.75} />Descargar</Button></DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-56 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-sm print:hidden">
          {/* Enlaces normales, para que no los precargue la navegación */}
          <DropdownMenu.Item asChild className={ITEM}><a href={excel}>Reporte en Excel</a></DropdownMenu.Item>
          {payments && <DropdownMenu.Item asChild className={ITEM}><a href={payments}>Pagos uno por uno (CSV)</a></DropdownMenu.Item>}
          {/* Se espera a que cierre el menú: imprimir detiene la página */}
          <DropdownMenu.Item className={ITEM} onSelect={() => { setTimeout(() => window.print(), 50); }}>Imprimir o guardar PDF</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
