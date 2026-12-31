'use client';

import Link from 'next/link';
import { useState } from 'react';
import { SEGMENT, SEGMENTED } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { presetPeriods, type Period } from '@/lib/reports';
import { cn } from '@/lib/utils';

/** Periodos de un clic y, aparte, dos fechas a elección. */
export function PeriodPicker({ path, period, today }: { path: string; period: Period; today: string }) {
  const presets = presetPeriods(today);
  // El día 1, "Hoy" y "Este mes" son el mismo periodo: solo se marca uno
  const active  = presets.findIndex(({ from, to }) => from === period.from && to === period.to);
  const [open, setOpen] = useState(active < 0);
  return (
    <div className="-mt-2 flex flex-wrap items-center gap-x-4 gap-y-3 print:hidden">
      <nav aria-label="Periodo" className={cn(SEGMENTED, 'max-sm:w-full')}>
        {presets.map(({ label, from, to }, index) => (
          <Link key={label} href={`${path}?${new URLSearchParams({ from, to })}`} aria-current={index === active && !open ? 'page' : undefined} className={cn(SEGMENT, 'max-sm:flex-auto max-sm:px-1 max-sm:text-xs')}>{label}</Link>
        ))}
        <button type="button" aria-pressed={open} onClick={() => setOpen(!open || active < 0)} className={cn(SEGMENT, 'max-sm:flex-auto max-sm:px-1 max-sm:text-xs')}>Fechas</button>
      </nav>
      {open && (
        <form action={path} className="flex flex-wrap items-center gap-2 max-sm:w-full">
          <Input type="date" name="from" aria-label="Desde" defaultValue={period.from} required className="h-8 w-36 tabular-nums max-sm:min-w-36 max-sm:flex-1" />
          <span className="text-muted-foreground">al</span>
          <Input type="date" name="to" aria-label="Hasta" defaultValue={period.to} required className="h-8 w-36 tabular-nums max-sm:min-w-36 max-sm:flex-1" />
          <Button type="submit" variant="outline">Ver</Button>
        </form>
      )}
    </div>
  );
}
