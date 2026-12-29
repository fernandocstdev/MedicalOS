import { ArrowLeftIcon, TriangleAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { DOCUMENT_TYPE_LABELS, DOCUMENT_TYPES, ENCOUNTER_WRITE_ROLES, hasRole, type DocumentTypeName } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatLongDate, formatTime, localDateOf, todayIn } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { activeBranches, type Branch } from '@/lib/branches';
import type { ConsentTemplate } from '@/lib/documents';
import { diagnosisText, type Encounter } from '@/lib/encounters';
import type { MedicalRecord } from '@/lib/medical-record';
import { ageText, isMinor } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { summaryDraft, type SummarySource } from '@/lib/summary';
import { ConsentIssueForm } from './consent-issue-form';
import { DocumentForm } from './document-form';
import { SummaryForm } from './summary-form';

export default async function NewDocumentPage(props: PageProps<'/consultas/[id]/documentos/nuevo'>) {
  const [{ id }, { tipo }, me] = await Promise.all([props.params, props.searchParams, getMe()]);
  const type = DOCUMENT_TYPES.find((item) => item === tipo);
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
  const form = { encounterId: encounter.id, branches: branches.map(({ id: value, name }) => ({ id: value, name })), hasAppointment: encounter.appointment !== null };
  const draft = source && summaryDraft(source, medical, encounter.id, me.tenant.timezone);
  const missingAddress = branches.filter((branch) => !branch.address);

  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href={`/consultas/${id}`}><ArrowLeftIcon /> Consulta</Link>
      </Button>
      <PageHeader title={DOCUMENT_TYPE_LABELS[type]} description={`${patient.firstName} ${patient.lastName} · ${ageText(patient.dateOfBirth)}`} />
      <div className="flex flex-col gap-4">
        {type === 'PRESCRIPTION' && medical.allergies.length > 0 && (
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertDescription>Alergias: {medical.allergies.map((item) => item.substance).join(', ')}</AlertDescription>
          </Alert>
        )}
        {type === 'PRESCRIPTION' && medical.allergyStatus === 'UNKNOWN' && (
          <Alert><AlertDescription>No se ha preguntado al paciente si tiene alergias.</AlertDescription></Alert>
        )}
        {missingAddress.length > 0 && (
          <Alert>
            <AlertDescription>
              Falta el domicilio de {missingAddress.map((branch) => branch.name).join(', ')}, que debe ir impreso en {type === 'CONSENT' ? 'los consentimientos' : 'los documentos'}. Se captura en Configuración → Sucursales.
            </AlertDescription>
          </Alert>
        )}
        <Card>
          <CardContent>
            {draft && <SummaryForm {...form} specialty={encounter.specialty.name} initial={draft.values} partial={draft.partial} />}
            {type === 'CONSENT' && <ConsentIssueForm {...form} templates={consents} minor={isMinor(patient.dateOfBirth, todayIn(me.tenant.timezone))} />}
            {type !== 'CONSENT' && type !== 'SUMMARY' && (
              <DocumentForm {...form} type={type} initial={initialText(type, encounter, me.tenant.timezone)} today={todayIn(me.tenant.timezone)} />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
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
