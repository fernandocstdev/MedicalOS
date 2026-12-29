'use client';

import { ChevronDownIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ConfidentialChip } from '@/components/encounter-status';
import { EvolutionChart } from '@/components/evolution-chart';
import { Section } from '@/components/section';
import { NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select';
import { formatDateTime, localDateOf } from '@/lib/agenda';
import { changeText, measureText, type MeasureGroup } from '@/lib/evolution';
import { formatDate } from '@/lib/patients';

/** Evolución del paciente: lo que se midió en sus consultas, una gráfica a la vez. */
export function EvolutionSection({ groups, timeZone }: { groups: MeasureGroup[]; timeZone: string }) {
  const measures = groups.flatMap((group) => group.measures);
  // La presión es lo que más se vigila; si no hay, lo primero que se haya medido
  const [id, setId] = useState((measures.find((item) => item.id === 'pressure') ?? measures[0]).id);
  const measure = measures.find((item) => item.id === id) ?? measures[0];
  const group   = groups.find((item) => item.measures.includes(measure));
  const { label, points, unit } = measure;
  const first = points[0], previous = points[points.length - 2], last = points[points.length - 1];
  const day = (iso: string) => formatDate(localDateOf(iso, timeZone));

  return (
    <Section
      title={measures.length === 1 ? label : (
        // El título es el selector: se ve qué se está graficando y ahí mismo se cambia
        <span className="relative -my-1 -ml-2 inline-flex max-w-[calc(100%+0.5rem)] items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-muted has-[select:focus-visible]:ring-2 has-[select:focus-visible]:ring-ring">
          <span aria-hidden className="truncate">{label}</span>
          <ChevronDownIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <select aria-label="Evolución de" value={measure.id} onChange={(event) => setId(event.target.value)} className="absolute inset-0 size-full cursor-pointer text-[16px] opacity-0">
            {groups.map(({ id: groupId, title, measures: items }) => (
              <NativeSelectOptGroup key={groupId} label={title}>
                {items.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.label}</NativeSelectOption>)}
              </NativeSelectOptGroup>
            ))}
          </select>
        </span>
      )}
      action={<span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">{group?.confidential && <ConfidentialChip />}{unit && `${unit}, `}desde el {day(first.at)}</span>}
    >
      <EvolutionChart key={measure.id} measure={measure} timeZone={timeZone} />
      <details className="mt-2 text-xs">
        <summary className="w-fit cursor-pointer rounded-md text-muted-foreground tabular-nums outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          {changeText(measure, previous, last)} desde la anterior. Ver las {points.length} mediciones
        </summary>
        <div className="mt-2 max-h-64 overflow-y-auto rounded-xl bg-muted px-4 text-sm">
          <table className="w-full tabular-nums">
            <thead className="sr-only"><tr><th scope="col">Fecha</th><th scope="col">{label}</th></tr></thead>
            <tbody className="divide-y">
              {points.toReversed().map((point, index) => (
                <tr key={index}>
                  <td className="py-2.5"><Link href={`/consultas/${point.encounterId}`} className="hover:underline">{formatDateTime(point.at, timeZone)}</Link></td>
                  <td className="py-2.5 text-right font-medium">{measureText(measure, point)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Section>
  );
}
