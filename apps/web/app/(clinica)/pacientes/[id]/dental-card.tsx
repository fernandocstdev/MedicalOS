'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toothName } from '@medicalos/types';
import { DentalChart, DentalSummary, DentitionPicker } from '@/components/dental-chart';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateTime } from '@/lib/agenda';
import { entryText, type DentalEntry, type DentitionView } from '@/lib/dental';

/** Odontograma actual del paciente y la historia de cada pieza. Se cambia desde una consulta dental. */
export function DentalCard({ entries, initialView, timeZone }: { entries: DentalEntry[]; initialView: DentitionView; timeZone: string }) {
  const [view, setView]   = useState(initialView);
  const [tooth, setTooth] = useState<number | null>(null);
  const open    = entries.filter(({ closedAt }) => closedAt === null);
  const history = entries.filter((entry) => entry.tooth === tooth);

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle>Odontograma</CardTitle>
        <CardDescription>El estado actual. Elige una pieza para ver su historia.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <DentitionPicker view={view} onChange={(next) => { setView(next); setTooth(null); }} />
        <DentalChart entries={open} view={view} selected={tooth === null ? [] : [tooth]} onSelect={(next) => setTooth(next === tooth ? null : next)} />
        {tooth !== null && (
          <section aria-labelledby="tooth-history" className="rounded-xl border p-4 text-sm">
            <h3 id="tooth-history" className="mb-3 text-base font-medium">Pieza {tooth}<span className="font-normal text-muted-foreground"> · {toothName(tooth)}</span></h3>
            {history.length === 0 ? <p className="text-muted-foreground">Sin registros.</p> : (
              <ul className="flex flex-col divide-y">
                {history.map((entry) => (
                  <li key={entry.id} className="py-2 wrap-anywhere first:pt-0 last:pb-0">
                    <p className={entry.closedAt ? 'text-muted-foreground' : 'font-medium'}>{entryText(entry)}</p>
                    {entry.note && <p>{entry.note}</p>}
                    <p className="text-xs text-muted-foreground">
                      <Link href={`/consultas/${entry.encounterId}`} className="hover:text-foreground hover:underline">{formatDateTime(entry.recordedAt, timeZone)}</Link> · {entry.recordedBy.firstName} {entry.recordedBy.lastName}
                      {entry.closedAt && ` · dejó de aplicar el ${formatDateTime(entry.closedAt, timeZone)}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {open.length > 0 && <DentalSummary entries={open} />}
      </CardContent>
    </Card>
  );
}
