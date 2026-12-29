'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toothName } from '@medicalos/types';
import { DentalChart, DentalSummary, DentitionPicker } from '@/components/dental-chart';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateTime } from '@/lib/agenda';
import { fileHref, type PatientFile } from '@/lib/files';
import { entryText, type DentalEntry, type DentitionView } from '@/lib/dental';

/** Odontograma actual del paciente y la historia de cada pieza. Se cambia desde una consulta dental. */
export function DentalCard({ patientId, entries, files, initialView, timeZone }: { patientId: string; entries: DentalEntry[]; files: PatientFile[]; initialView: DentitionView; timeZone: string }) {
  const [view, setView]   = useState(initialView);
  const [tooth, setTooth] = useState<number | null>(null);
  const open    = entries.filter(({ closedAt }) => closedAt === null);
  const history = entries.filter((entry) => entry.tooth === tooth);
  const images  = files.filter((file) => file.tooth === tooth);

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
            {images.length > 0 && (
              <ul aria-label="Archivos de la pieza" className="mt-3 flex flex-col gap-1 border-t pt-3">
                {images.map((file) => (
                  <li key={file.id} className="wrap-anywhere">
                    <a href={fileHref(patientId, file.id)} target="_blank" rel="noreferrer" className="font-medium hover:underline">{file.name}</a>
                    <span className="text-muted-foreground"> · {formatDateTime(file.createdAt, timeZone)}</span>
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
