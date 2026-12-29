import { ArrowLeftIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { CONSENT_FIELDS, DOCUMENT_TYPE_LABELS, ENCOUNTER_WRITE_ROLES, hasRole, SUMMARY_FIELDS } from '@medicalos/types';
import { CancelIssued } from '@/components/cancel-issued';
import { Paper, PaperSection, PaperSignature } from '@/components/paper';
import { PrintButton } from '@/components/print-button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { doctorName, formatDateTime, formatLongDate, localDateOf, shiftDate } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { doseText, formatFolio, type ClinicalDocument, type DocumentBody } from '@/lib/documents';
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
  const { provider, patient } = letterhead;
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

      <Paper letterhead={letterhead} title={DOCUMENT_TYPE_LABELS[document.type]} reference={`Folio ${formatFolio(document.folio)}`} date={document.issuedAt} timeZone={timeZone}
        footer={document.type === 'CONSENT' ? (
          <footer className="mt-auto grid break-inside-avoid grid-cols-2 gap-x-8 gap-y-16 pt-16 text-center">
            {document.content.representative
              ? <Signature name={document.content.representative.name} detail={`${document.content.representative.relationship} del paciente`} />
              : <Signature name={`${patient.firstName} ${patient.lastName}`} detail="Paciente" />}
            <Signature name={doctorName(provider)} detail={`Cédula profesional ${provider.licenseNumber}`} />
            <Signature name="Testigo 1" detail="Nombre completo y firma" />
            <Signature name="Testigo 2" detail="Nombre completo y firma" />
          </footer>
        ) : <PaperSignature provider={provider} />}>
        {document.cancelledAt && (
          <p className="rounded-lg border-2 border-destructive p-3 text-destructive">
            <strong>CANCELADO, sin validez.</strong> {document.cancelReason}
            {document.cancelledBy && ` (${doctorName(document.cancelledBy)}, ${formatLongDate(localDateOf(document.cancelledAt, timeZone)).toLowerCase()})`}
          </p>
        )}

        <Content {...document} />
      </Paper>
    </div>
  );
}

function Signature({ name, detail }: { name: string; detail: string }) {
  return (
    <div>
      <p className="border-t border-foreground pt-2 wrap-anywhere">{name}</p>
      <p className="text-muted-foreground">{detail}</p>
    </div>
  );
}

function Content({ type, content }: DocumentBody) {
  switch (type) {
    case 'CONSENT':
      return (
        <>
          <h2 className="text-lg font-semibold">{content.title}</h2>
          {CONSENT_FIELDS.map(({ name, label }) => <PaperSection key={name} title={label} text={content[name]} />)}
        </>
      );
    case 'SUMMARY':
      return SUMMARY_FIELDS.map(({ name, label }) => <PaperSection key={name} title={label} text={content[name]} />);
    case 'PRESCRIPTION':
      return (
        <>
          <ol className="flex list-decimal flex-col gap-4 pl-5">
            {content.items.map((item, index) => (
              <li key={index} className="break-inside-avoid">
                <p className="font-semibold">{item.name}{item.presentation && <span className="font-normal">, {item.presentation}</span>}</p>
                <p>{doseText(item)}</p>
              </li>
            ))}
          </ol>
          <PaperSection title="Indicaciones" text={content.notes} />
        </>
      );
    case 'STUDY_ORDER':
      return (
        <>
          <ol className="flex list-decimal flex-col gap-3 pl-5">
            {content.items.map((item, index) => (
              <li key={index} className="break-inside-avoid">
                <p className="font-semibold">{item.name}</p>
                {item.notes && <p>{item.notes}</p>}
              </li>
            ))}
          </ol>
          <PaperSection title="Notas" text={content.notes} />
        </>
      );
    case 'REST_NOTE':
      return (
        <>
          <p className="whitespace-pre-line">{content.body}</p>
          <p>
            <span className="text-muted-foreground">Periodo: </span>
            <strong>
              {content.days === 1 ? '1 día' : `${content.days} días`}, {content.days === 1
                ? formatLongDate(content.startDate).toLowerCase()
                : `del ${formatLongDate(content.startDate).toLowerCase()} al ${formatLongDate(shiftDate(content.startDate, content.days - 1)).toLowerCase()}`}
            </strong>
          </p>
        </>
      );
    default:
      return <p className="whitespace-pre-line">{content.body}</p>;
  }
}
