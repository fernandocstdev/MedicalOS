import type { ReactNode } from 'react';
import { DocumentLetterhead } from '@/components/document-letterhead';
import { doctorName, formatLongDate, formatTime, localDateOf } from '@/lib/agenda';
import { ageAt, type ClinicalDocument } from '@/lib/documents';
import { formatRecordNumber, SEX_LABELS } from '@/lib/patients';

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

/** Hoja imprimible con los datos que la NOM-004 (5.9 y 5.10) pide en cada nota. */
export function Paper({ letterhead, title, reference, date, timeZone, children, footer }: Props) {
  const { patient } = letterhead;
  return (
    <article className="paper flex min-h-[60rem] flex-col gap-6 rounded-xl border p-6 text-sm sm:p-10 print:min-h-0 print:rounded-none print:border-0 print:p-0">
      <DocumentLetterhead {...letterhead} />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="tabular-nums text-muted-foreground">{reference} · {formatLongDate(localDateOf(date, timeZone))}, {formatTime(date, timeZone)}</p>
      </div>
      <p>
        <span className="text-muted-foreground">Paciente: </span>
        <strong>{patient.firstName} {patient.lastName}</strong> · {ageAt(patient.dateOfBirth, date)} · {SEX_LABELS[patient.sex]}
        {patient.recordNumber !== undefined && <span className="tabular-nums"> · {formatRecordNumber(patient.recordNumber)}</span>}
      </p>
      {children}
      {footer}
    </article>
  );
}

/** Apartado con título; vacío no se imprime. Uno largo puede seguir en la hoja siguiente. */
export function PaperSection({ title, text, children }: { title: string; text?: string | null; children?: ReactNode }) {
  if (!text && !children) return null;
  return (
    <section>
      <h2 className="break-after-avoid font-semibold">{title}</h2>
      {text && <p className="whitespace-pre-line wrap-anywhere">{text}</p>}
      {children}
    </section>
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
