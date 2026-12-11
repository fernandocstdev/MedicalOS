import { BanIcon, FileTextIcon } from 'lucide-react';
import Link from 'next/link';
import { DOCUMENT_TYPE_LABELS } from '@medicalos/types';
import { doctorName, formatDateTime } from '@/lib/agenda';
import { formatFolio, type DocumentSummary } from '@/lib/documents';

/** Recetas, órdenes y constancias emitidas; cada una abre su versión para imprimir. */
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
                {DOCUMENT_TYPE_LABELS[item.type]} <span className="tabular-nums">{formatFolio(item.folio)}</span>
                <span className="text-muted-foreground"> · {formatDateTime(item.issuedAt, timeZone)} · {doctorName(item.provider)}</span>
              </span>
            </span>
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
