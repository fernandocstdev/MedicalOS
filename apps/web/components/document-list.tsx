import { BanIcon, CircleCheckBigIcon, CircleSlashIcon, ClockIcon, FileTextIcon, PenLineIcon } from 'lucide-react';
import Link from 'next/link';
import { DOCUMENT_TYPE_LABELS } from '@medicalos/types';
import { StatusChip } from '@/components/status-chip';
import { doctorName, formatDateTime } from '@/lib/agenda';
import { formatFolio, type DocumentSummary } from '@/lib/documents';

/** Si al consentimiento ya se le ligó el documento firmado en papel. */
export function SignatureChip({ status }: { status: 'PENDING' | 'SIGNED' }) {
  return status === 'SIGNED'
    ? <StatusChip icon={CircleCheckBigIcon} tone="success">Firmado</StatusChip>
    : <StatusChip icon={PenLineIcon} tone="warning">Falta la firma</StatusChip>;
}

/** Si ya llegaron los resultados de una orden de estudios. */
export function StudiesChip({ total, missing, closed }: NonNullable<DocumentSummary['studies']>) {
  if (missing === 0) return <StatusChip icon={CircleCheckBigIcon} tone="success">Con resultados</StatusChip>;
  if (closed)        return <StatusChip icon={CircleSlashIcon} tone="neutral">Ya no se espera</StatusChip>;
  return (
    <StatusChip icon={ClockIcon} tone="warning">
      {total === 1 ? 'Falta el resultado' : missing === total ? 'Faltan los resultados' : `${missing === 1 ? 'Falta' : 'Faltan'} ${missing} de ${total}`}
    </StatusChip>
  );
}

/** Recetas, órdenes, constancias, consentimientos y resúmenes emitidos; cada uno abre su versión para imprimir. */
export function DocumentList({ documents, timeZone }: { documents: DocumentSummary[]; timeZone: string }) {
  if (documents.length === 0) return <p className="text-sm text-muted-foreground">Sin documentos emitidos.</p>;
  return (
    <ul className="flex flex-col divide-y">
      {documents.map((item) => (
        <li key={item.id}>
          <Link href={`/documentos/${item.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-muted/50">
            <span className="flex items-center gap-2">
              <FileTextIcon aria-hidden className="size-4 text-muted-foreground" strokeWidth={1.75} />
              <span>
                {DOCUMENT_TYPE_LABELS[item.type]}{item.title && `: ${item.title}`} <span className="tabular-nums">{formatFolio(item.folio)}</span>
                <span className="text-muted-foreground"> · {formatDateTime(item.issuedAt, timeZone)} · {doctorName(item.provider)}</span>
              </span>
            </span>
            {item.signature && <SignatureChip status={item.signature} />}
            {item.studies && <StudiesChip {...item.studies} />}
            {item.cancelledAt && <StatusChip icon={BanIcon} tone="neutral">Cancelado</StatusChip>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
