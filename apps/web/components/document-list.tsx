import { BanIcon, CircleCheckBigIcon, FileTextIcon, PenLineIcon } from 'lucide-react';
import Link from 'next/link';
import { DOCUMENT_TYPE_LABELS } from '@medicalos/types';
import { doctorName, formatDateTime } from '@/lib/agenda';
import { formatFolio, type DocumentSummary } from '@/lib/documents';
import { cn } from '@/lib/utils';

/** Si al consentimiento ya se le ligó el documento firmado en papel. */
export function SignatureChip({ status }: { status: 'PENDING' | 'SIGNED' }) {
  const signed = status === 'SIGNED';
  const Icon = signed ? CircleCheckBigIcon : PenLineIcon;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', signed ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning')}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} /> {signed ? 'Firmado' : 'Falta la firma'}
    </span>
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
            {item.cancelledAt && (
              <span className="inline-flex items-center gap-1 rounded-md bg-destructive-soft px-2 py-0.5 text-xs font-medium text-destructive">
                <BanIcon aria-hidden className="size-3.5" strokeWidth={1.75} /> Cancelado
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
