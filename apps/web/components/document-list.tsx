import { BanIcon, CircleCheckBigIcon, CircleSlashIcon, ClockIcon, FileTextIcon, PenLineIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { DOCUMENT_TYPE_LABELS } from '@medicalos/types';
import { doctorName, formatDateTime } from '@/lib/agenda';
import { formatFolio, type DocumentSummary } from '@/lib/documents';
import { cn } from '@/lib/utils';

/** Si al consentimiento ya se le ligó el documento firmado en papel. */
export function SignatureChip({ status }: { status: 'PENDING' | 'SIGNED' }) {
  return status === 'SIGNED'
    ? <StatusChip icon={CircleCheckBigIcon} className="bg-success-soft text-success">Firmado</StatusChip>
    : <StatusChip icon={PenLineIcon} className="bg-warning-soft text-warning">Falta la firma</StatusChip>;
}

/** Si ya llegaron los resultados de una orden de estudios. */
export function StudiesChip({ total, missing, closed }: NonNullable<DocumentSummary['studies']>) {
  if (missing === 0) return <StatusChip icon={CircleCheckBigIcon} className="bg-success-soft text-success">Con resultados</StatusChip>;
  if (closed)        return <StatusChip icon={CircleSlashIcon} className="bg-muted text-muted-foreground">Ya no se espera</StatusChip>;
  return (
    <StatusChip icon={ClockIcon} className="bg-warning-soft text-warning">
      {total === 1 ? 'Falta el resultado' : missing === total ? 'Faltan los resultados' : `${missing === 1 ? 'Falta' : 'Faltan'} ${missing} de ${total}`}
    </StatusChip>
  );
}

function StatusChip({ icon: Icon, className, children }: { icon: LucideIcon; className: string; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap tabular-nums', className)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} /> {children}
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
            {item.studies && <StudiesChip {...item.studies} />}
            {item.cancelledAt && <StatusChip icon={BanIcon} className="bg-destructive-soft text-destructive">Cancelado</StatusChip>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
