import { ChevronLeftIcon, CircleXIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { StatusChip } from '@/components/status-chip';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface HeaderProps {
  title:        ReactNode;
  description?: ReactNode;
  /** A la derecha: botones o el estado */
  actions?:     ReactNode;
  /** De dónde se llega, si no es una sección del menú */
  back?:        { href: string; label: string };
}

/** Encabezado de una sección de la configuración. */
export function SettingsHeader({ title, description, actions, back }: HeaderProps) {
  return (
    <>
      {back && (
        <Button asChild variant="ghost" size="sm" className="-mb-2 -ml-2.5 max-w-full self-start text-foreground">
          <Link href={back.href}><ChevronLeftIcon /><span className="truncate">{back.label}</span></Link>
        </Button>
      )}
      <header className="flex flex-wrap items-center justify-between gap-3.5">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-balance wrap-anywhere">{title}</h1>
          {description && <div className="max-w-prose wrap-anywhere text-muted-foreground">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
    </>
  );
}

interface TableProps {
  columns:  { label: ReactNode; className?: string }[];
  /** Filas (`TableRow`); la primera celda lleva `relative` y su `RowLink` */
  children: ReactNode;
}

/** Lista de una sección, sin tarjeta: el texto queda alineado con el título y el resalte de la fila sobresale un poco. */
export function SettingsTable({ columns, children }: TableProps) {
  return (
    <div className="@container -mx-3 [&_td]:h-12.5 [&_td]:py-1.5 [&_td]:whitespace-normal [&_td]:wrap-anywhere [&_th]:h-8 [&_tr]:border-border/60 [&_tr]:hover:bg-transparent [&_tr>*:first-child]:pl-3 [&_tr>*:last-child]:pr-3">
      <Table>
        <TableHeader>
          <TableRow>{columns.map(({ label, className }, index) => <TableHead key={index} className={className}>{label}</TableHead>)}</TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}

/** Lo que ya no se usa (sucursal, servicio, consultorio). */
export const InactiveChip = ({ children }: { children: ReactNode }) => <StatusChip icon={CircleXIcon} tone="neutral">{children}</StatusChip>;

/** Una acción aparte de lo que se edita (desactivar, reenviar): qué pasa al hacerla y su botón. */
export function SettingsAction({ title, description, error, notice, children }: { title: string; description: ReactNode; error?: string; notice?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="font-semibold">{title}</h2>
          <p className="max-w-prose wrap-anywhere text-muted-foreground">{description}</p>
        </div>
        <div className="flex flex-wrap gap-2">{children}</div>
      </div>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {notice && <Alert role="status"><AlertDescription>{notice}</AlertDescription></Alert>}
    </section>
  );
}
