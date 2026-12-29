'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ConfidentialChip } from '@/components/encounter-status';
import { EvolutionChart } from '@/components/evolution-chart';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select';
import { formatDateTime, localDateOf } from '@/lib/agenda';
import { changeText, measureText, type Measure, type MeasureGroup } from '@/lib/evolution';
import { formatDate } from '@/lib/patients';
import { cn } from '@/lib/utils';

/** Evolución del paciente: lo que se midió en sus consultas, una gráfica a la vez. */
export function EvolutionCard({ groups, timeZone }: { groups: MeasureGroup[]; timeZone: string }) {
  const measures = groups.flatMap((group) => group.measures);
  const [id, setId] = useState(measures[0].id);
  const measure = measures.find((item) => item.id === id) ?? measures[0];

  return (
    <Card className="mt-4">
      <CardHeader><CardTitle>Evolución</CardTitle></CardHeader>
      <CardContent className={cn('grid gap-6', measures.length > 1 && 'md:grid-cols-[15rem_minmax(0,1fr)]')}>
        {measures.length > 1 && <>
          <NativeSelect aria-label="Medición" value={measure.id} onChange={(event) => setId(event.target.value)} className="w-full md:hidden">
            {groups.map(({ id: groupId, title, measures: items }) => (
              <NativeSelectOptGroup key={groupId} label={title}>
                {items.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.label}</NativeSelectOption>)}
              </NativeSelectOptGroup>
            ))}
          </NativeSelect>
          <div className="hidden flex-col gap-4 md:flex">
            {groups.map(({ id: groupId, title, confidential, measures: items }) => (
              <section key={groupId} aria-label={title}>
                <h3 className="mb-1 flex flex-wrap items-center gap-2 px-2.5 text-xs font-medium text-muted-foreground">{title}{confidential && <ConfidentialChip />}</h3>
                {items.map((item) => (
                  <button key={item.id} type="button" aria-pressed={item.id === measure.id} onClick={() => setId(item.id)}
                    className="flex min-h-9 w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset aria-pressed:bg-secondary aria-pressed:text-accent-foreground pointer-coarse:min-h-11">
                    <span className="min-w-0 wrap-anywhere">{item.label}</span>
                    <span className="shrink-0 tabular-nums">{measureText(item, item.points[item.points.length - 1])}</span>
                  </button>
                ))}
              </section>
            ))}
          </div>
        </>}
        <MeasureDetail key={measure.id} measure={measure} timeZone={timeZone} />
      </CardContent>
    </Card>
  );
}

function MeasureDetail({ measure, timeZone }: { measure: Measure; timeZone: string }) {
  const { label, points } = measure;
  const first = points[0], previous = points[points.length - 2], last = points[points.length - 1];
  const day = (iso: string) => formatDate(localDateOf(iso, timeZone));
  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-4">
      <div>
        <h3 className="text-sm text-muted-foreground">{label}, última del {day(last.at)}</h3>
        <p className="text-2xl font-medium tracking-[-0.03em]">{measureText(measure, last)}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Desde la anterior: <span className="text-foreground tabular-nums">{changeText(measure, previous, last)}</span>
          {points.length > 2 && <> · Desde el {day(first.at)}: <span className="text-foreground tabular-nums">{changeText(measure, first, last)}</span></>}
        </p>
      </div>
      <EvolutionChart measure={measure} timeZone={timeZone} />
      <details className="text-sm">
        <summary className="w-fit cursor-pointer rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">Ver las {points.length} mediciones</summary>
        <div className="mt-2 max-h-64 overflow-y-auto">
          <table className="w-full tabular-nums">
            <thead className="sr-only"><tr><th scope="col">Fecha</th><th scope="col">{label}</th></tr></thead>
            <tbody className="divide-y">
              {points.toReversed().map((point, index) => (
                <tr key={index}>
                  <td className="py-2"><Link href={`/consultas/${point.encounterId}`} className="hover:underline">{formatDateTime(point.at, timeZone)}</Link></td>
                  <td className="py-2 pr-2 text-right font-medium">{measureText(measure, point)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
