import type { ReactNode } from 'react';
import { CONSENT_FIELDS, DOCUMENT_TYPE_LABELS, SUMMARY_FIELDS } from '@medicalos/types';
import { Paper, PaperSection, PaperSignature } from '@/components/paper';
import { doctorName, formatLongDate, shiftDate } from '@/lib/agenda';
import { doseText, type ClinicalDocument, type DocumentBody } from '@/lib/documents';

interface Props {
  letterhead: ClinicalDocument['letterhead'];
  body:       DocumentBody;
  /** El folio */
  reference:  string;
  date:       string;
  timeZone:   string;
  /** Antes del contenido, p. ej. que está cancelado */
  children?:  ReactNode;
}

/** Un documento como se imprime: el emitido y la vista previa al capturarlo. */
export function DocumentPaper({ letterhead, body, reference, date, timeZone, children }: Props) {
  const { provider, patient } = letterhead;
  return (
    <Paper letterhead={letterhead} title={DOCUMENT_TYPE_LABELS[body.type]} reference={reference} date={date} timeZone={timeZone}
      footer={body.type === 'CONSENT' ? (
        <footer className="mt-auto grid break-inside-avoid grid-cols-2 gap-x-8 gap-y-16 pt-16 text-center">
          {body.content.representative
            ? <Signature name={body.content.representative.name} detail={`${body.content.representative.relationship} del paciente`} />
            : <Signature name={`${patient.firstName} ${patient.lastName}`} detail="Paciente" />}
          <Signature name={doctorName(provider)} detail={`Cédula profesional ${provider.licenseNumber}`} />
          <Signature name="Testigo 1" detail="Nombre completo y firma" />
          <Signature name="Testigo 2" detail="Nombre completo y firma" />
        </footer>
      ) : <PaperSignature provider={provider} />}>
      {children}
      <Content {...body} />
    </Paper>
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
