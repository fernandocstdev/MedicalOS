'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ConfidentialChip, EncounterStatusChip } from '@/components/encounter-status';
import { Section } from '@/components/section';
import { doctorName, localDateOf } from '@/lib/agenda';
import { diagnosisText, type EncounterSummary, type SpecialtyRecord } from '@/lib/encounters';
import { formatDate } from '@/lib/patients';

interface Props {
  records:  SpecialtyRecord[];
  timeZone: string;
}

const newestFirst = (records: SpecialtyRecord[]) =>
  records.flatMap((record) => record.encounters).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

/** Las últimas consultas, para el resumen. */
export function RecentEncounters({ records, timeZone, limit = 3 }: Props & { limit?: number }) {
  const encounters = newestFirst(records).slice(0, limit);
  return (
    <Section title="Consultas recientes">
      {encounters.length === 0
        ? <p className="text-muted-foreground">Aún no tiene consultas.</p>
        : <EncounterList encounters={encounters} timeZone={timeZone} showSpecialty={records.length > 1} />}
    </Section>
  );
}

/** Consultas del expediente: todas juntas o solo las del apartado de una especialidad (ADR 0007). */
export function AllEncounters({ records, timeZone }: Props) {
  const [recordId, setRecordId] = useState<string | null>(null);
  // Con una sola especialidad no hay nada que elegir: se muestra su apartado
  const record     = records.length === 1 ? records[0] : records.find(({ id }) => id === recordId);
  const encounters = record?.encounters ?? newestFirst(records);
  const all   = records.reduce((sum, item) => sum + item.encounterCount, 0);
  const total = record?.encounterCount ?? all;
  const options = [
    { id: null, label: 'Todas', count: all },
    ...records.map((item) => ({ id: item.id, label: item.specialty.name, count: item.encounterCount })),
  ];

  return (
    <Section title="Todas las consultas">
      {records.length > 1 && (
        <div role="group" aria-label="Especialidad" className="mb-2 flex flex-wrap gap-1">
          {options.map(({ id, label, count }) => (
            <button key={id ?? 'all'} type="button" aria-pressed={(record?.id ?? null) === id} onClick={() => setRecordId(id)}
              className="min-h-7 max-w-full rounded-lg px-2.5 text-left text-xs font-medium wrap-anywhere text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-secondary aria-pressed:text-foreground pointer-coarse:min-h-10">
              {label} <span className="font-normal text-muted-foreground tabular-nums">{count}</span>
            </button>
          ))}
        </div>
      )}
      {record && (
        <p className="text-xs text-muted-foreground">
          {records.length === 1 && `${record.specialty.name}, a`}{records.length > 1 && 'A'} cargo de {doctorName(record.primaryProvider)} desde el {formatDate(localDateOf(record.openedAt, timeZone))}
        </p>
      )}
      {encounters.length === 0
        ? <p className="text-muted-foreground">Aún no tiene consultas.</p>
        : <EncounterList encounters={encounters} timeZone={timeZone} showSpecialty={!record} />}
      {total > encounters.length && (
        <p className="mt-2 text-xs text-muted-foreground">Se muestran {encounters.length} de {total}: las más recientes{!record && ' de cada especialidad'}.</p>
      )}
    </Section>
  );
}

function EncounterList({ encounters, timeZone, showSpecialty }: { encounters: EncounterSummary[]; timeZone: string; showSpecialty: boolean }) {
  return (
    <ul className="divide-y border-b">
      {encounters.map((encounter) => {
        const { id, access, specialty, provider, diagnoses, status } = encounter;
        const title  = (access === 'FULL' && encounter.reason) || specialty.name;
        const detail = access === 'FULL' ? diagnoses.map(diagnosisText).join(', ') : '';
        return (
          <li key={id} className="py-3">
            <div className="flex items-baseline justify-between gap-4">
              <span className="min-w-0">
                {access === 'NONE'
                  ? <span className="font-medium wrap-anywhere">{title}</span>
                  : <Link href={`/consultas/${id}`} className="line-clamp-2 rounded-sm font-medium wrap-anywhere outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{title}</Link>}
              </span>
              <span className="flex shrink-0 flex-wrap items-center justify-end gap-2 text-muted-foreground tabular-nums">
                {specialty.confidential && <ConfidentialChip />}
                {/* Lo normal es que esté firmada: solo se marca la que falta terminar */}
                {status === 'DRAFT' && <EncounterStatusChip status={status} />}
                {formatDate(localDateOf(encounter.date, timeZone))}
              </span>
            </div>
            {detail && <p className="mt-0.5 line-clamp-2 wrap-anywhere">{detail}</p>}
            <p className="mt-0.5 text-xs text-muted-foreground">{showSpecialty && title !== specialty.name && `${specialty.name} · `}{doctorName(provider)}</p>
          </li>
        );
      })}
    </ul>
  );
}
