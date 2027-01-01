import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { hasRole, MEDICAL_INFO_ROLES } from '@medicalos/types';
import { HistoryVersionList } from '@/components/history-version-list';
import { capitalize, formatDateTime } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { actionLabel, authorText, changedFieldsText, CHANGES_LIMIT, type PatientChanges } from '@/lib/patient-changes';
import { getMe } from '@/lib/session';
import { HistoryPage, LimitNote } from '../../../[id]/history-page';
import { loadPatient } from '../../../[id]/load';
import { RecordTabs } from '../../../[id]/record-tabs';

export const metadata: Metadata = { title: 'Historial de cambios' };

/** Quién cambió la ficha y cuándo, y qué decían antes los antecedentes. */
export default async function PatientChangesPage(props: PageProps<'/pacientes/[id]/cambios'>) {
  const { id } = await props.params;
  const [patient, me] = await Promise.all([loadPatient(id), getMe()]);
  if (!hasRole(me.user.role, MEDICAL_INFO_ROLES)) redirect(`/pacientes/${patient.id}`);
  const { changes, historyVersions } = await apiFetch<PatientChanges>(`/patients/${encodeURIComponent(patient.id)}/changes`);
  const timeZone = me.tenant.timezone;

  const tabs = [
    {
      id: 'antecedentes', label: 'Antecedentes', content: historyVersions.length === 0 ? <p className="text-muted-foreground">Sin antecedentes capturados.</p> : (
        <div>
          <div className="border-y"><HistoryVersionList versions={historyVersions} timeZone={timeZone} /></div>
          <LimitNote count={historyVersions.length} limit={CHANGES_LIMIT} />
        </div>
      ),
    },
    {
      id: 'ficha', label: 'Toda la ficha', content: changes.length === 0 ? <p className="text-muted-foreground">Sin cambios registrados.</p> : (
        <div>
          <ol className="divide-y border-y">
            {changes.map((change) => (
              <li key={change.id} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2.5">
                <div className="min-w-0 flex-[1_1_14rem]">
                  <p className="font-medium">{actionLabel(change.action)}</p>
                  {changedFieldsText(change) && <p className="text-xs text-muted-foreground">{changedFieldsText(change)}</p>}
                </div>
                <p className="text-xs leading-5 wrap-anywhere text-muted-foreground tabular-nums">{capitalize(formatDateTime(change.at, timeZone))} · {authorText(change.by)}</p>
              </li>
            ))}
          </ol>
          <LimitNote count={changes.length} limit={CHANGES_LIMIT} />
        </div>
      ),
    },
  ];

  return (
    <HistoryPage patient={patient} title="Historial de cambios">
      <RecordTabs tabs={tabs} label="Qué cambios ver" />
    </HistoryPage>
  );
}
