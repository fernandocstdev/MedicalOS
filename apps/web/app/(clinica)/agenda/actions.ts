'use server';

import { apiFetch } from '@/lib/api-client';
import { doctorName, localDateOf } from '@/lib/agenda';
import type { SpecialtyRecord } from '@/lib/encounters';
import { formatDate } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { loadBackground, type PatientBackground } from '../home-actions';

/** Consultas anteriores que se listan; las demás están en la ficha. */
const PAST_LIMIT = 3;

export interface PastEncounter { id: string; title: string; date: string; text: string; href: string | null }
export interface PatientHistory extends PatientBackground {
  /** `null`: no se pudieron leer, o el rol no las ve */
  encounters: PastEncounter[] | null;
}

/** Lo que conviene leer antes de atender. Se pide con un botón: cada lectura queda en la bitácora. `null`: no se pudo leer. */
export async function loadHistory(patientId: string, currentEncounterId?: string): Promise<PatientHistory | null> {
  const [me, background, records] = await Promise.all([
    getMe(), loadBackground(patientId),
    apiFetch<SpecialtyRecord[]>(`/patients/${encodeURIComponent(patientId)}/encounters`).catch(() => null),
  ]);
  if (!background) return null;
  const encounters = records && records.flatMap((record) => record.encounters)
    .filter(({ id, started }) => started && id !== currentEncounterId)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, PAST_LIMIT)
    .map(({ id, access, reason, specialty, diagnoses, provider, date }) => ({
      id, date: formatDate(localDateOf(date, me.tenant.timezone)),
      title: access === 'FULL' ? reason ?? specialty.name : specialty.name,
      text:  access === 'NONE' ? 'Confidencial' : diagnoses.map(({ description }) => description).join(', ') || doctorName(provider),
      href:  access === 'NONE' ? null : `/consultas/${id}`,
    }));
  return { ...background, encounters };
}
