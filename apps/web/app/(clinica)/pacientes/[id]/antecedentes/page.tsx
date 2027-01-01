import { redirect } from 'next/navigation';
import { hasRole, MEDICAL_INFO_ROLES } from '@medicalos/types';
import { apiFetch } from '@/lib/api-client';
import { historyFormValues, type MedicalRecord } from '@/lib/medical-record';
import { getMe } from '@/lib/session';
import { updateHistory } from '../medical-actions';
import { loadPatient } from '../load';
import { HistoryForm } from './history-form';

export default async function MedicalHistoryPage(props: PageProps<'/pacientes/[id]/antecedentes'>) {
  const { id } = await props.params;
  const [patient, me] = await Promise.all([loadPatient(id), getMe()]);
  if (!hasRole(me.user.role, MEDICAL_INFO_ROLES)) redirect(`/pacientes/${patient.id}`);
  const record = await apiFetch<MedicalRecord>(`/patients/${encodeURIComponent(patient.id)}/medical`);
  const initial = historyFormValues(record.history);
  const hasObstetric = ['menarcheAge', 'pregnancies', 'births', 'cesareans', 'abortions', 'gynecoObstetricNotes'].some((field) => initial[field]);

  return (
    <HistoryForm
      patientName={`${patient.firstName} ${patient.lastName}`}
      action={updateHistory.bind(null, patient.id, initial)}
      initial={initial}
      showObstetric={patient.sex !== 'MALE' || hasObstetric}
      cancelHref={`/pacientes/${patient.id}?vista=datos`}
    />
  );
}
