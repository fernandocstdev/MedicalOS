import type { ReactNode } from 'react';
import { DocumentLetterhead } from '@/components/document-letterhead';
import { doctorName, formatLongDate, formatTime, localDateOf } from '@/lib/agenda';
import { ageAt, type ClinicalDocument } from '@/lib/documents';
import { formatRecordNumber, SEX_LABELS } from '@/lib/patients';
import { cn } from '@/lib/utils';

interface Props {
  letterhead: ClinicalDocument['letterhead'];
  title:      string;
  /** Va antes de la fecha: el folio o la especialidad */
  reference:  string;
  /** Cuándo se emitió o se atendió; la edad que se imprime es la de ese día */
  date:       string;
  timeZone:   string;
  children:   ReactNode;
  footer:     ReactNode;
}

/** Papel: siempre claro; al imprimir pierde sus márgenes, que los pone la página. */
export function Sheet({ className, children }: { className?: string; children: ReactNode }) {
  return <article className={cn('paper flex flex-col gap-6 p-6 text-sm wrap-break-word sm:p-10 print:p-0', className)}>{children}</article>;
}

/** Largo mínimo de las hojas que llevan firma al pie: proporción de una hoja carta. */
export const SHEET_HEIGHT = 'min-h-[46.5rem] print:min-h-0';

/** Hoja imprimible con los datos que la NOM-004 (5.9 y 5.10) pide en cada nota. */
export function Paper({ letterhead, title, reference, date, timeZone, children, footer }: Props) {
  const { patient } = letterhead;
  return (
    <Sheet className={SHEET_HEIGHT}>
      <DocumentLetterhead {...letterhead} />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="tabular-nums text-muted-foreground">{reference} · {formatLongDate(localDateOf(date, timeZone))}, {formatTime(date, timeZone)}</p>
      </div>
      <p>
        <span className="text-muted-foreground">Paciente: </span>
        <strong>{patient.firstName} {patient.lastName}</strong> · {ageAt(patient.dateOfBirth, date)} · {SEX_LABELS[patient.sex]}
        {patient.recordNumber !== undefined && <span className="tabular-nums"> · {formatRecordNumber(patient.recordNumber)}</span>}
      </p>
      {children}
      {footer}
    </Sheet>
  );
}

/** Apartado con título; vacío no se imprime. Uno largo puede seguir en la hoja siguiente. */
export function PaperSection({ title, text, children }: { title: string; text?: string | null; children?: ReactNode }) {
  if (!text && !children) return null;
  return (
    <section>
      <h3 className="break-after-avoid font-semibold">{title}</h3>
      {text && <p className="whitespace-pre-line wrap-anywhere">{text}</p>}
      {children}
    </section>
  );
}

/** Aviso en la hoja de algo cancelado, para que no se use si ya estaba impresa o guardada. */
export function PaperCancelled({ reason, detail }: { reason?: string | null; detail?: string }) {
  return (
    <p className="rounded-lg border-2 border-destructive p-3 wrap-anywhere text-destructive">
      <strong>CANCELADO, sin validez.</strong> {reason}{detail && ` (${detail})`}
    </p>
  );
}

/** Espacio para la firma autógrafa del profesional. */
export function PaperSignature({ provider, note }: { provider: ClinicalDocument['letterhead']['provider']; note?: string }) {
  return (
    <footer className="mt-auto break-inside-avoid pt-20 text-center">
      <p className="mx-auto w-72 border-t border-foreground pt-2">{doctorName(provider)}</p>
      <p className="text-muted-foreground">Cédula profesional {provider.licenseNumber}</p>
      <p className="text-muted-foreground">Firma</p>
      {note && <p className="mt-4 text-muted-foreground">{note}</p>}
    </footer>
  );
}
