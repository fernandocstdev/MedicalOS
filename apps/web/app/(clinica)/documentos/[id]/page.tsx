import { ArrowLeftIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { DOCUMENT_TYPE_LABELS, ENCOUNTER_WRITE_ROLES, hasRole } from '@medicalos/types';
import { CancelIssued } from '@/components/cancel-issued';
import { DocumentPaper } from '@/components/document-paper';
import { PrintButton } from '@/components/print-button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { doctorName, formatDateTime, formatLongDate, localDateOf } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { formatFolio, type ClinicalDocument } from '@/lib/documents';
import type { PatientFile } from '@/lib/files';
import { getMe } from '@/lib/session';
import { cancelDocument } from '../actions';
import { SignedFileCard } from './signed-file-card';
import { StudyResultsCard } from './study-results-card';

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
  const timeZone = me.tenant.timezone;
  const { signedFile, followUp, studies } = document;
  const byline = (iso: string, by: { firstName: string; lastName: string }) => `${formatDateTime(iso, timeZone)} · ${doctorName(by)}`;
  const files = document.canSetSignedFile ? await apiFetch<PatientFile[]>(`/patients/${document.patientId}/files`) : [];

  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={`/consultas/${document.encounterId}`}><ArrowLeftIcon /> Consulta</Link>
        </Button>
        <div className="flex flex-wrap gap-2">
          {document.canCancel && <CancelIssued noun="documento" action={cancelDocument.bind(null, document.id)} />}
          <PrintButton />
        </div>
      </div>

      {document.type === 'CONSENT' && (signedFile || !document.cancelledAt) && (
        <SignedFileCard
          document={{ id: document.id, encounterId: document.encounterId, patientId: document.patientId, canEdit: document.canSetSignedFile }}
          fileName={`Consentimiento ${formatFolio(document.folio)} firmado`}
          signed={signedFile && { id: signedFile.id, name: signedFile.name, detail: byline(signedFile.createdAt, signedFile.uploadedBy) }}
          candidates={files.filter((file) => file.category === 'CONSENT' && !file.documentId && (!file.encounter || file.encounter.id === document.encounterId))
            .map(({ id: value, name }) => ({ id: value, name }))}
        />
      )}

      {document.type === 'STUDY_ORDER' && followUp && studies && (
        <StudyResultsCard
          document={{ id: document.id, encounterId: document.encounterId, patientId: document.patientId, canEdit: followUp.canEdit }}
          status={studies} studies={document.content.items.map(({ name }) => name)} candidates={followUp.candidates}
          results={followUp.results.map(({ id: fileId, name, items, createdAt, uploadedBy }) => ({ id: fileId, name, items, detail: byline(createdAt, uploadedBy) }))}
          closure={followUp.closure && { reason: followUp.closure.reason, detail: byline(followUp.closure.closedAt, followUp.closure.closedBy) }}
        />
      )}

      <DocumentPaper letterhead={letterhead} body={document} reference={`Folio ${formatFolio(document.folio)}`} date={document.issuedAt} timeZone={timeZone}>
        {document.cancelledAt && (
          <p className="rounded-lg border-2 border-destructive p-3 text-destructive">
            <strong>CANCELADO, sin validez.</strong> {document.cancelReason}
            {document.cancelledBy && ` (${doctorName(document.cancelledBy)}, ${formatLongDate(localDateOf(document.cancelledAt, timeZone)).toLowerCase()})`}
          </p>
        )}
      </DocumentPaper>
    </div>
  );
}
