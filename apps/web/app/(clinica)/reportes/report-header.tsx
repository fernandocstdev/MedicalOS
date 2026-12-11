import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { formatDate } from '@/lib/patients';
import { presetPeriods, type Period } from '@/lib/reports';
import { cn } from '@/lib/utils';

interface Props { title: string; path: string; period: Period; error?: string; today: string; actions?: ReactNode }

/** Título y selector de periodo, en la URL para poder compartirla. */
export function ReportHeader({ title, path, period, error, today, actions }: Props) {
  return (
    <>
      <PageHeader title={title} actions={<div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
        description={period.from === period.to ? formatDate(period.from) : `Del ${formatDate(period.from)} al ${formatDate(period.to)}`} />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 print:hidden">
        <nav aria-label="Periodo" className="flex flex-wrap gap-1 text-sm">
          {presetPeriods(today).map(({ label, from, to }) => {
            const active = from === period.from && to === period.to;
            return (
              <Link key={label} href={`${path}?${new URLSearchParams({ from, to })}`} aria-current={active ? 'page' : undefined}
                className={cn('rounded-lg px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground',
                  active && 'bg-accent font-medium text-accent-foreground hover:text-accent-foreground')}>
                {label}
              </Link>
            );
          })}
        </nav>
        <form key={`${period.from}${period.to}`} action={path} className="flex flex-wrap items-end gap-2">
          <Field className="w-36"><FieldLabel htmlFor="from">Desde</FieldLabel><Input id="from" type="date" name="from" defaultValue={period.from} required /></Field>
          <Field className="w-36"><FieldLabel htmlFor="to">Hasta</FieldLabel><Input id="to" type="date" name="to" defaultValue={period.to} required /></Field>
          <Button type="submit" variant="outline">Ver</Button>
        </form>
      </div>
      {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{error} Se muestra el mes en curso.</AlertDescription></Alert>}
    </>
  );
}
