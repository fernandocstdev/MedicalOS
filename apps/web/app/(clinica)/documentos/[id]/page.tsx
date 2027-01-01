import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { DOCUMENT_TYPE_LABELS, ENCOUNTER_WRITE_ROLES, hasRole } from '@medicalos/types';
import { CancelIssued } from '@/components/cancel-issued';
import { DocumentPaper } from '@/components/document-paper';
import { PaperCancelled } from '@/components/paper';
import { Fact, Facts } from '@/components/section';
import { SheetLayout } from '@/components/sheet-layout';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { doctorName, formatDateTime, formatLongDate, localDateOf } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { formatFolio, type ClinicalDocument } from '@/lib/documents';
import type { PatientFile } from '@/lib/files';
import { getMe } from '@/lib/session';
import { cancelDocument } from '../actions';
import { StudyResults } from '../study-results';
import { SignedFile } from './signed-file';

/** `null`: sin permiso. Memoizado: el título y la página hacen una sola consulta (y un registro en la bitácora). */
const loadDocument = cache(async (id: string): Promise<ClinicalDocument | null> => {
  const me = await getMe();
  if (!hasRole(me.user.role, ENCOUNTER_WRITE_ROLES)) return null;
  try {
    return await apiFetch<ClinicalDocument>(`/documents/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    if (error instanceof ApiError && error.status === 403) return null;
    throw error;
  }
});

/** El título es el nombre de archivo que propone el navegador al guardar como PDF; sin datos del paciente. */
export async function generateMetadata(props: PageProps<'/documentos/[id]'>): Promise<Metadata> {
  const document = await loadDocument((await props.params).id);
  return { title: document ? `${DOCUMENT_TYPE_LABELS[document.type]} ${formatFolio(document.folio)}` : 'MedicalOS' };
}

export default async function DocumentPage(props: PageProps<'/documentos/[id]'>) {
  const { id } = await props.params;
  const [me, document] = await Promise.all([getMe(), loadDocument(id)]);
  if (!document) return <Alert variant="destructive"><AlertDescription>No tienes permiso para ver este documento.</AlertDescription></Alert>;

  const { letterhead } = document;
  const { patient, branch } = letterhead;
  const timeZone = me.tenant.timezone;
  const { signedFile, followUp, studies } = document;
  const byline = (iso: string, by: { firstName: string; lastName: string }) => `${formatDateTime(iso, timeZone)} · ${doctorName(by)}`;
  const files = document.canSetSignedFile ? await apiFetch<PatientFile[]>(`/patients/${document.patientId}/files`) : [];
  const title = DOCUMENT_TYPE_LABELS[document.type];
  const reference = `Folio ${formatFolio(document.folio)}`;

  return (
    <SheetLayout
      back={{ href: `/consultas/${document.encounterId}`, label: 'Consulta' }} title={title} reference={reference}
      actions={document.canCancel && <CancelIssued noun="documento" action={cancelDocument.bind(null, document.id)} />}
      cancelled={document.cancelledAt ? {
        reason: document.cancelReason,
        detail: [formatDateTime(document.cancelledAt, timeZone), document.cancelledBy && doctorName(document.cancelledBy)].filter(Boolean).join(' · '),
      } : null}
      facts={
        <Facts>
          <Fact label="Paciente"><Link href={`/pacientes/${document.patientId}`} prefetch={false} className="underline-offset-4 hover:underline">{patient.firstName} {patient.lastName}</Link></Fact>
          <Fact label="Emitió">{doctorName(document.provider)}</Fact>
          <Fact label="Fecha">{formatDateTime(document.issuedAt, timeZone)}</Fact>
          <Fact label="Sucursal">{branch.name}</Fact>
        </Facts>
      }
      paper={
        <DocumentPaper letterhead={letterhead} body={document} reference={reference} date={document.issuedAt} timeZone={timeZone}>
          {document.cancelledAt && (
            <PaperCancelled reason={document.cancelReason}
              detail={document.cancelledBy ? `${doctorName(document.cancelledBy)}, ${formatLongDate(localDateOf(document.cancelledAt, timeZone)).toLowerCase()}` : undefined} />
          )}
        </DocumentPaper>
      }>
      {document.type === 'CONSENT' && (signedFile || !document.cancelledAt) && (
        <SignedFile
          document={{ id: document.id, encounterId: document.encounterId, patientId: document.patientId, canEdit: document.canSetSignedFile }}
          fileName={`Consentimiento ${formatFolio(document.folio)} firmado`}
          signed={signedFile && { id: signedFile.id, name: signedFile.name, detail: byline(signedFile.createdAt, signedFile.uploadedBy) }}
          candidates={files.filter((file) => file.category === 'CONSENT' && !file.documentId && (!file.encounter || file.encounter.id === document.encounterId))
            .map(({ id: value, name }) => ({ id: value, name }))}
        />
      )}
      {document.type === 'STUDY_ORDER' && followUp && studies && (
        <StudyResults order={document} items={document.content.items} studies={studies} followUp={followUp} timeZone={timeZone} />
      )}
    </SheetLayout>
  );
}
