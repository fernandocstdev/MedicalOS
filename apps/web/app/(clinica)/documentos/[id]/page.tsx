import { ArrowLeftIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { CONSENT_FIELDS, DOCUMENT_TYPE_LABELS, ENCOUNTER_WRITE_ROLES, hasRole } from '@medicalos/types';
import { CancelIssued } from '@/components/cancel-issued';
import { DocumentLetterhead } from '@/components/document-letterhead';
import { PrintButton } from '@/components/print-button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { doctorName, formatDateTime, formatLongDate, formatTime, localDateOf, shiftDate } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { ageAt, doseText, formatFolio, type ClinicalDocument, type DocumentBody } from '@/lib/documents';
import type { PatientFile } from '@/lib/files';
import { SEX_LABELS } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { cancelDocument } from '../actions';
import { SignedFileCard } from './signed-file-card';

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
  const issuedOn = localDateOf(document.issuedAt, timeZone);
  const { signedFile } = document;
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
          signed={signedFile && { id: signedFile.id, name: signedFile.name, detail: `${formatDateTime(signedFile.createdAt, timeZone)} · ${signedFile.uploadedBy.firstName} ${signedFile.uploadedBy.lastName}` }}
          candidates={files.filter((file) => file.category === 'CONSENT' && !file.documentId && (!file.encounter || file.encounter.id === document.encounterId))
            .map(({ id: value, name }) => ({ id: value, name }))}
        />
      )}

      <article className="paper flex min-h-[60rem] flex-col gap-6 rounded-xl border p-6 text-sm sm:p-10 print:min-h-0 print:rounded-none print:border-0 print:p-0">
        <DocumentLetterhead {...letterhead} />

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-xl font-semibold">{DOCUMENT_TYPE_LABELS[document.type]}</h1>
          <p className="tabular-nums text-muted-foreground">Folio {formatFolio(document.folio)} · {formatLongDate(issuedOn)}, {formatTime(document.issuedAt, timeZone)}</p>
        </div>

        {document.cancelledAt && (
          <p className="rounded-lg border-2 border-destructive p-3 text-destructive">
            <strong>CANCELADO, sin validez.</strong> {document.cancelReason}
            {document.cancelledBy && ` (${doctorName(document.cancelledBy)}, ${formatLongDate(localDateOf(document.cancelledAt, timeZone)).toLowerCase()})`}
          </p>
        )}

        <p>
          <span className="text-muted-foreground">Paciente: </span>
          <strong>{patient.firstName} {patient.lastName}</strong> · {ageAt(patient.dateOfBirth, document.issuedAt)} · {SEX_LABELS[patient.sex]}
        </p>

        <Content {...document} />

        {document.type === 'CONSENT' ? (
          <footer className="mt-auto grid break-inside-avoid grid-cols-2 gap-x-8 gap-y-16 pt-16 text-center">
            {document.content.representative
              ? <Signature name={document.content.representative.name} detail={`${document.content.representative.relationship} del paciente`} />
              : <Signature name={`${patient.firstName} ${patient.lastName}`} detail="Paciente" />}
            <Signature name={doctorName(provider)} detail={`Cédula profesional ${provider.licenseNumber}`} />
            <Signature name="Testigo 1" detail="Nombre completo y firma" />
            <Signature name="Testigo 2" detail="Nombre completo y firma" />
          </footer>
        ) : (
          <footer className="mt-auto break-inside-avoid pt-20 text-center">
            <p className="mx-auto w-72 border-t border-foreground pt-2">{doctorName(provider)}</p>
            <p className="text-muted-foreground">Cédula profesional {provider.licenseNumber}</p>
            <p className="text-muted-foreground">Firma</p>
          </footer>
        )}
      </article>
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
          {CONSENT_FIELDS.map(({ name, label }) => <Notes key={name} title={label} text={content[name]} />)}
        </>
      );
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
          <Notes title="Indicaciones" text={content.notes} />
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
          <Notes title="Notas" text={content.notes} />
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

function Notes({ title, text }: { title: string; text?: string | null }) {
  if (!text) return null;
  return (
    <section className="break-inside-avoid">
      <h2 className="font-semibold">{title}</h2>
      <p className="whitespace-pre-line">{text}</p>
    </section>
  );
}
