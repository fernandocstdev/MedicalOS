import { redirect } from 'next/navigation';
import { hasRole, MEDICAL_INFO_ROLES } from '@medicalos/types';
import { HistoryVersionList } from '@/components/history-version-list';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { capitalize, formatDateTime } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { actionLabel, authorText, changedFieldsText, CHANGES_LIMIT, type PatientChanges } from '@/lib/patient-changes';
import { formatRecordNumber } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { loadPatient } from '../load';

/** Quién cambió la ficha y cuándo, y qué decían antes los antecedentes. */
export default async function PatientChangesPage(props: PageProps<'/pacientes/[id]/cambios'>) {
  const { id } = await props.params;
  const [patient, me] = await Promise.all([loadPatient(id), getMe()]);
  if (!hasRole(me.user.role, MEDICAL_INFO_ROLES)) redirect(`/pacientes/${patient.id}`);
  const { changes, historyVersions } = await apiFetch<PatientChanges>(`/patients/${encodeURIComponent(patient.id)}/changes`);
  const timeZone = me.tenant.timezone;

  return (
    <>
      <PageHeader title="Historial de cambios"
        description={`${patient.firstName} ${patient.lastName} · ${formatRecordNumber(patient.recordNumber)}`} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Antecedentes</CardTitle></CardHeader>
          <CardContent>
            {historyVersions.length === 0
              ? <p className="text-sm text-muted-foreground">Sin antecedentes capturados.</p>
              : <HistoryVersionList versions={historyVersions} timeZone={timeZone} />}
            <LimitNote count={historyVersions.length} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Toda la ficha</CardTitle></CardHeader>
          <CardContent>
            {changes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin cambios registrados.</p>
            ) : (
              <ol className="flex flex-col divide-y text-sm">
                {changes.map((change) => (
                  <li key={change.id} className="py-2.5">
                    <p>
                      <span className="font-medium">{actionLabel(change.action)}</span>
                      {changedFieldsText(change) && <span>: {changedFieldsText(change)}</span>}
                    </p>
                    <p className="text-muted-foreground">{capitalize(formatDateTime(change.at, timeZone))} · {authorText(change.by)}</p>
                  </li>
                ))}
              </ol>
            )}
            <LimitNote count={changes.length} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

const LimitNote = ({ count }: { count: number }) =>
  (count >= CHANGES_LIMIT ? <p className="mt-2 text-xs text-muted-foreground">Se muestran los {CHANGES_LIMIT} más recientes.</p> : null);
