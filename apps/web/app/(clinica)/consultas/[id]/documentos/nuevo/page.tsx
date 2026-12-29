import { notFound, redirect } from 'next/navigation';
import { DOCUMENT_TYPES, ENCOUNTER_WRITE_ROLES, hasRole, type DocumentTypeName } from '@medicalos/types';
import { AllergyChip } from '@/components/allergy-chip';
import { Fact, Facts } from '@/components/section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { formatLongDate, formatTime, localDateOf, todayIn } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { activeBranches, type Branch } from '@/lib/branches';
import type { ConsentTemplate } from '@/lib/documents';
import { diagnosisText, type Encounter } from '@/lib/encounters';
import { STATUS_TEXT, type MedicalRecord } from '@/lib/medical-record';
import { ageText, formatDate, isMinor } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { summaryDraft, type SummarySource } from '@/lib/summary';
import { ConsentIssueForm } from './consent-issue-form';
import { DocumentForm } from './document-form';
import { SummaryForm } from './summary-form';

export default async function NewDocumentPage(props: PageProps<'/consultas/[id]/documentos/nuevo'>) {
  const [{ id }, { tipo }, me] = await Promise.all([props.params, props.searchParams, getMe()]);
  const type = tipo === undefined ? 'PRESCRIPTION' : DOCUMENT_TYPES.find((item) => item === tipo);
  if (!type) notFound();
  if (!hasRole(me.user.role, ENCOUNTER_WRITE_ROLES)) redirect(`/consultas/${id}`);

  const encounter = await apiFetch<Encounter>(`/encounters/${encodeURIComponent(id)}`).catch((error) => {
    if (error instanceof ApiError && [400, 403, 404].includes(error.status)) notFound();
    throw error;
  });
  if (encounter.provider.id !== me.user.providerId) redirect(`/consultas/${id}`);

  const { patient } = encounter;
  const [medical, branches, consents, source] = await Promise.all([
    apiFetch<MedicalRecord>(`/patients/${patient.id}/medical`),
    apiFetch<Branch[]>('/branches').then(activeBranches),
    type === 'CONSENT' ? apiFetch<ConsentTemplate[]>('/consent-templates') : Promise.resolve([]),
    type === 'SUMMARY' ? apiFetch<SummarySource>(`/encounters/${encounter.id}/summary-source`) : null,
  ]);
  const timeZone = me.tenant.timezone;
  const draft = source && summaryDraft(source, medical, encounter.id, timeZone);
  const missingAddress = branches.filter((branch) => !branch.address);
  const heading = (
    <>
      <header>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Nuevo documento</h1>
        <p className="text-muted-foreground tabular-nums wrap-anywhere">{patient.firstName} {patient.lastName}, consulta del {formatDate(localDateOf(encounter.date, timeZone))}</p>
      </header>
      {type === 'PRESCRIPTION' && (
        <Facts>
          <Fact label="Alergias">
            {medical.allergies.length > 0
              ? <span className="flex flex-wrap gap-1.5 sm:justify-end">{medical.allergies.map(({ id: key, substance, severity }) => <AllergyChip key={key}>{substance}{severity === 'SEVERE' && ', grave'}</AllergyChip>)}</span>
              : medical.allergyStatus === 'NONE' ? STATUS_TEXT.allergies.NONE : 'No se ha preguntado al paciente'}
          </Fact>
        </Facts>
      )}
      {missingAddress.length > 0 && (
        <Alert>
          <AlertDescription>
            Falta el domicilio de {missingAddress.map((branch) => branch.name).join(', ')}, que debe ir impreso en {type === 'CONSENT' ? 'los consentimientos' : 'los documentos'}. Se captura en Configuración → Sucursales.
          </AlertDescription>
        </Alert>
      )}
    </>
  );
  const form = {
    encounterId: encounter.id, heading, timeZone, now: new Date().toISOString(), hasAppointment: encounter.appointment !== null,
    branches: branches.map(({ id: value, name, address, phone }) => ({ id: value, name, address, phone })),
    letterhead: {
      clinicName: me.tenant.name, logoUrl: null, patient,
      provider: { firstName: encounter.provider.firstName, lastName: encounter.provider.lastName, specialty: encounter.specialty.name, licenseNumber: encounter.licenseNumber, degreeInstitution: null },
    },
  };

  if (draft) return <SummaryForm {...form} specialty={encounter.specialty.name} initial={draft.values} partial={draft.partial} />;
  if (type === 'CONSENT') return <ConsentIssueForm {...form} templates={consents} minor={isMinor(patient.dateOfBirth, todayIn(timeZone))} />;
  if (type === 'SUMMARY') return null;
  // `key`: al cambiar de tipo se empieza de nuevo
  return <DocumentForm key={type} {...form} type={type} initial={initialText(type, encounter, timeZone)} today={todayIn(timeZone)} />;
}

/** Texto de arranque, tomado de la consulta; el médico lo ajusta. */
function initialText(type: DocumentTypeName, { patient, note, date, specialty }: Encounter, timeZone: string): string {
  const name = `${patient.firstName} ${patient.lastName}`;
  switch (type) {
    case 'INSTRUCTIONS': return note?.plan ?? '';
    case 'STUDY_ORDER':  return note?.diagnoses.length ? `Diagnóstico: ${note.diagnoses.map(diagnosisText).join(', ')}` : '';
    case 'CERTIFICATE':
      return `A quien corresponda:\n\nCertifico que examiné a ${name}, de ${ageText(patient.dateOfBirth)} de edad, y que al momento de la exploración ____________________.\n\nSe extiende a petición del interesado, para los fines que convengan.`;
    case 'REST_NOTE':
      return `A quien corresponda:\n\nHago constar que ${name} fue atendido(a) en consulta y que, por su estado de salud, se le indica reposo durante el periodo señalado.`;
    case 'ATTENDANCE':
      // Sin la especialidad si es confidencial: el papel lo leerá el trabajo o la escuela
      return `A quien corresponda:\n\nHago constar que ${name} acudió a consulta${specialty.confidential ? '' : ` de ${specialty.name.toLowerCase()}`} el ${formatLongDate(localDateOf(date, timeZone)).toLowerCase()} a las ${formatTime(date, timeZone)} horas.`;
    default: return '';
  }
}
