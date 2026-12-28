'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ConfidentialChip, EncounterStatusChip } from '@/components/encounter-status';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { capitalize, doctorName, formatDateTime, localDateOf } from '@/lib/agenda';
import { diagnosisText, type EncounterSummary, type SpecialtyRecord } from '@/lib/encounters';
import { formatDate } from '@/lib/patients';

interface Props {
  records:  SpecialtyRecord[];
  timeZone: string;
}

/** Consultas del expediente: todas juntas o solo las del apartado de una especialidad (ADR 0007). */
export function EncountersCard({ records, timeZone }: Props) {
  const [recordId, setRecordId] = useState<string | null>(null);
  // Con una sola especialidad no hay nada que elegir: se muestra su apartado
  const record     = records.length === 1 ? records[0] : records.find(({ id }) => id === recordId);
  const encounters = record?.encounters
    ?? records.flatMap((item) => item.encounters).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const total = record?.encounterCount ?? records.reduce((sum, item) => sum + item.encounterCount, 0);
  const options = [
    { id: null, label: 'Todas', count: records.reduce((sum, item) => sum + item.encounterCount, 0) },
    ...records.map((item) => ({ id: item.id, label: item.specialty.name, count: item.encounterCount })),
  ];

  return (
    <Card className="mt-4">
      <CardHeader><CardTitle>Consultas</CardTitle></CardHeader>
      <CardContent>
        {records.length === 0 && <p className="text-sm text-muted-foreground">Sin consultas registradas.</p>}

        {records.length > 1 && (
          <div role="group" aria-label="Especialidad" className="mb-4 flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1">
            {options.map(({ id, label, count }) => (
              <button key={id ?? 'all'} type="button" aria-pressed={(record?.id ?? null) === id} onClick={() => setRecordId(id)}
                className="min-h-8 max-w-full rounded-md px-3 text-left text-sm wrap-anywhere text-muted-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-foreground pointer-coarse:min-h-10">
                {label} <span className="font-normal text-muted-foreground tabular-nums">{count}</span>
              </button>
            ))}
          </div>
        )}

        {record && (
          <dl className="mb-4 flex flex-wrap gap-x-8 gap-y-3 text-sm">
            {[
              // Con varias, el selector ya dice cuál es
              ...(records.length === 1 ? [['Especialidad', record.specialty.name]] : []),
              ['Responsable', doctorName(record.primaryProvider)],
              ['Abierto el', formatDate(localDateOf(record.openedAt, timeZone))],
            ].map(([label, text]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        )}

        {encounters.length > 0 && (
          <ul className="flex flex-col divide-y">
            {encounters.map((encounter) => (
              <li key={encounter.id}><EncounterRow encounter={encounter} timeZone={timeZone} showSpecialty={!record} /></li>
            ))}
          </ul>
        )}
        {total > encounters.length && (
          <p className="mt-2 text-xs text-muted-foreground">Se muestran {encounters.length} de {total}: las más recientes{!record && ' de cada especialidad'}.</p>
        )}
      </CardContent>
    </Card>
  );
}

function EncounterRow({ encounter, timeZone, showSpecialty }: { encounter: EncounterSummary; timeZone: string; showSpecialty: boolean }) {
  const summary = [encounter.reason, encounter.diagnoses.map(diagnosisText).join(', ')].filter(Boolean).join(' → ');
  const content = (
    <>
      <span className="min-w-0">
        {capitalize(formatDateTime(encounter.date, timeZone))}
        <span className="text-muted-foreground">{showSpecialty && ` · ${encounter.specialty.name}`} · {doctorName(encounter.provider)}</span>
        {summary && <span className="block truncate text-muted-foreground">{summary}</span>}
      </span>
      <span className="flex flex-wrap gap-2">
        {encounter.specialty.confidential && <ConfidentialChip />}
        <EncounterStatusChip status={encounter.status} />
      </span>
    </>
  );
  const row = 'flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm';
  return encounter.access === 'NONE'
    ? <div className={row}>{content}</div>
    : <Link href={`/consultas/${encounter.id}`} className={`${row} hover:bg-muted/50`}>{content}</Link>;
}
