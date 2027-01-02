import { FileTextIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { APPOINTMENT_STATUS_LABELS, ARCO_REQUEST_STATUS_LABELS, ARCO_REQUEST_TYPE_LABELS, DOCUMENT_TYPE_LABELS, PATIENT_FILE_CATEGORY_LABELS, QUOTE_STATUS_LABELS, type AppointmentStatusName } from '@medicalos/types';
import { HistoryVersionList } from '@/components/history-version-list';
import { Sheet } from '@/components/paper';
import { Fact, Facts, Section } from '@/components/section';
import { SheetLayout } from '@/components/sheet-layout';
import { doctorName, formatDateTime } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import type { PatientExport } from '@/lib/arco';
import { requireArcoAdmin } from '@/lib/arco-server';
import {
  ALLERGY_CATEGORY_LABELS, ALLERGY_SEVERITY_LABELS, BLOOD_TYPE_LABELS, HISTORY_TEXT_FIELDS, OBSTETRIC_FIELDS,
  STATUS_TEXT, SUBSTANCE_USE_LABELS,
} from '@/lib/medical-record';
import { documentText, formatFolio, type DocumentBody } from '@/lib/documents';
import { diagnosisText, NOTE_FIELDS, vitalRows } from '@/lib/encounters';
import { fileHref, formatBytes } from '@/lib/files';
import { dentalEntryLine } from '@/lib/dental';
import { formSections } from '@/lib/specialty-form';
import { formatPrice } from '@/lib/services';
import { formatDate, formatPhone, formatRecordNumber, MARITAL_STATUS_LABELS, SEX_LABELS } from '@/lib/patients';

/** Nombre de archivo que propone el navegador al guardar como PDF; sin datos del paciente. */
export const metadata: Metadata = { title: 'Datos personales del paciente' };

/**
 * Copia de los datos personales del paciente para atender el derecho de acceso.
 * Funciona también con pacientes dados de baja (se abre desde la solicitud ARCO).
 */
export default async function PatientDataPage(props: PageProps<'/pacientes/[id]/datos'>) {
  const { id } = await props.params;
  const { timeZone } = await requireArcoAdmin();

  const data = await apiFetch<PatientExport>(`/patients/${encodeURIComponent(id)}/export`).catch((error) => {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  });
  const { patient, clinic } = data;
  const dateTime = (iso: string) => formatDateTime(iso, timeZone);

  const personal = [
    ['Nombre', `${patient.firstName} ${patient.lastName}`],
    ['Número de expediente', formatRecordNumber(patient.recordNumber)],
    ['Fecha de nacimiento', formatDate(patient.dateOfBirth)],
    ['Sexo', SEX_LABELS[patient.sex]],
    ['CURP', patient.curp ?? '—'],
    ['Teléfono', formatPhone(patient.phone)],
    ['Correo', patient.email ?? '—'],
    ['Estado civil', patient.maritalStatus ? MARITAL_STATUS_LABELS[patient.maritalStatus] : '—'],
    ['Ocupación', patient.occupation ?? '—'],
    ['Domicilio', patient.address ?? '—'],
    ['Contacto de emergencia', [
      patient.emergencyContact.name, patient.emergencyContact.relationship,
      patient.emergencyContact.phone && formatPhone(patient.emergencyContact.phone),
    ].filter(Boolean).join(' · ') || '—'],
    ['Etiquetas', patient.tags.map(({ name }) => name).join(', ') || '—'],
  ] as const;
  const { history, allergies, medications } = data.medical;
  const removedText = (iso: string | null | undefined) => (iso ? ` (quitado el ${dateTime(iso)})` : '');
  const medicalRows: [string, string][] = [
    ['Tipo de sangre', history?.bloodType ? BLOOD_TYPE_LABELS[history.bloodType] : '—'],
    ['Alergias', allergies.length > 0
      ? allergies.map((a) => `${a.substance} (${ALLERGY_CATEGORY_LABELS[a.category]}${a.severity ? `, ${ALLERGY_SEVERITY_LABELS[a.severity]}` : ''}${a.reaction ? `, ${a.reaction}` : ''})${removedText(a.removedAt)}`).join('; ')
      : data.medical.allergyStatus === 'NONE' ? STATUS_TEXT.allergies.NONE : '—'],
    ['Medicamentos', medications.length > 0
      ? medications.map((m) => `${m.name}${m.dosage ? ` ${m.dosage}` : ''}${removedText(m.removedAt)}`).join('; ')
      : data.medical.medicationStatus === 'NONE' ? STATUS_TEXT.medications.NONE : '—'],
    ['Tabaquismo', history?.smoking ? SUBSTANCE_USE_LABELS[history.smoking] : '—'],
    ['Alcohol', history?.alcohol ? SUBSTANCE_USE_LABELS[history.alcohol] : '—'],
    ...HISTORY_TEXT_FIELDS.map(([field, label]) => [label, history?.[field] ?? '—'] as [string, string]),
    ...OBSTETRIC_FIELDS.filter(([field]) => history?.[field] != null).map(([field, label]) => [label, String(history?.[field])] as [string, string]),
    ...(history?.gynecoObstetricNotes ? [['Notas gineco-obstétricas', history.gynecoObstetricNotes] as [string, string]] : []),
    ['Observaciones', history?.notes ?? '—'],
  ];
  const privacy = [
    ['Aviso de privacidad', patient.consentGivenAt ? `Aceptado el ${dateTime(patient.consentGivenAt)}` : 'Sin registro'],
    ['Recordatorios y avisos', patient.remindersOptOutAt ? `Se opuso el ${dateTime(patient.remindersOptOutAt)}` : 'Los acepta'],
    ['Registrado', dateTime(patient.createdAt)],
    ['Última modificación', dateTime(patient.updatedAt)],
    ...(patient.deletedAt ? [['Dado de baja', dateTime(patient.deletedAt)] as const] : []),
  ] as const;

  const paper = (
    <Sheet>
      <header>
        <p className="text-muted-foreground">{clinic.legalName ?? clinic.name}</p>
        <h2 className="text-xl font-semibold">Datos personales del paciente</h2>
        <p className="text-muted-foreground">
          Copia generada el {dateTime(data.generatedAt)} para atender el derecho de acceso (LFPDPPP).
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element -- enlace temporal de otro origen */}
        {patient.photoUrl && <img src={patient.photoUrl} alt="Fotografía del paciente" width={96} height={96} className="mt-3 size-24 rounded-lg border object-cover" />}
      </header>

      {[['Datos de identificación y contacto', personal], ['Información médica general', medicalRows], ['Privacidad y registro', privacy]].map(([title, rows]) => (
        <section key={title as string} className="break-inside-avoid">
          <h3 className="mb-2 break-after-avoid text-base font-semibold">{title as string}</h3>
          <dl className="grid gap-x-6 gap-y-3 rounded-lg border p-4 sm:grid-cols-2">
            {(rows as readonly (readonly [string, string])[]).map(([label, text]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="wrap-anywhere whitespace-pre-line tabular-nums">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}

      {data.historyVersions.length > 1 && (
        <section>
          <h3 className="mb-2 break-after-avoid text-base font-semibold">Cambios en los antecedentes</h3>
          <div className="rounded-lg border px-4"><HistoryVersionList versions={data.historyVersions} timeZone={timeZone} /></div>
        </section>
      )}

      <section>
        <h3 className="mb-2 break-after-avoid text-base font-semibold">Consultas ({data.encounters.length})</h3>
        {data.encounters.length === 0 ? (
          <p className="text-muted-foreground">Sin consultas registradas.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.encounters.map(({ date, status, specialty, provider, detail }, index) => (
              <li key={index} className="rounded-lg border p-4">
                <h4 className="font-medium">
                  {dateTime(date)} · {specialty.name} · {doctorName(provider)}
                  {status !== 'SIGNED' && <span className="font-normal text-muted-foreground"> · {status === 'DRAFT' ? 'sin firmar' : 'cancelada, no forma parte del expediente'}</span>}
                </h4>
                {!detail ? (
                  <p className="mt-1 text-muted-foreground">
                    Apartado confidencial: la copia la entrega un profesional de {specialty.name}.
                  </p>
                ) : (
                  <dl className="mt-2 flex flex-col gap-2">
                    {[
                      ...NOTE_FIELDS.map(({ name, label }) => [label, detail.note?.[name]] as const),
                      ['Diagnósticos', detail.note?.diagnoses.map(diagnosisText).join('; ')] as const,
                      ...(detail.form ? formSections(detail.form) : []).map(({ title, rows }) => [
                        title, rows.map(([label, text]) => `${label}: ${text}`).join('\n'),
                      ] as const),
                      ['Odontograma', detail.dentalEntries.map((entry) => [
                        dentalEntryLine(entry), entry.closedAt && `dejó de aplicar el ${dateTime(entry.closedAt)}`,
                      ].filter(Boolean).join(' · ')).join('\n')] as const,
                      ...detail.vitalSigns.map((vitals) => [
                        `Signos vitales (${dateTime(vitals.measuredAt)})`, vitalRows(vitals).map((row) => row.join(': ')).join(' · '),
                      ] as const),
                      ...detail.addenda.map((addendum) => [
                        `Adenda (${dateTime(addendum.createdAt)}, ${doctorName(addendum.author)})`, `${addendum.reason}: ${addendum.content}`,
                      ] as const),
                      ...detail.documents.map((item) => [
                        `${DOCUMENT_TYPE_LABELS[item.type]} ${formatFolio(item.folio)}${item.cancelledAt ? ' (cancelado)' : ''}`, [documentText(item as DocumentBody), item.closureReason && `Ya no se esperan resultados: ${item.closureReason}`].filter(Boolean).join('\n'),
                      ] as const),
                    ].filter(([, text]) => text).map(([label, text], i) => (
                      <div key={i}>
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="wrap-anywhere whitespace-pre-line">{text}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {(data.files.length > 0 || data.confidentialFiles > 0) && (
        <section>
          <h3 className="mb-2 break-after-avoid text-base font-semibold">Archivos adjuntos ({data.files.length})</h3>
          {data.confidentialFiles > 0 && (
            <p className="mb-2">
              Además hay {data.confidentialFiles} en consultas confidenciales: la copia la entrega un profesional de la especialidad.
            </p>
          )}
          <ul className="flex flex-col gap-1 rounded-lg border p-4 wrap-anywhere tabular-nums empty:hidden">
            {data.files.map((file) => (
              <li key={file.id}>
                <span className="font-medium">{file.name}</span>
                {' '}· {PATIENT_FILE_CATEGORY_LABELS[file.category]} · {dateTime(file.createdAt)} · {formatBytes(file.sizeBytes)}
                {file.removedAt && ` · quitado el ${dateTime(file.removedAt)}`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.quotes.length > 0 && (
        <section>
          <h3 className="mb-2 break-after-avoid text-base font-semibold">Presupuestos ({data.quotes.length})</h3>
          <ul className="flex flex-col gap-1 rounded-lg border p-4 wrap-anywhere tabular-nums">
            {data.quotes.map((quote) => (
              <li key={quote.folio}>
                {dateTime(quote.createdAt)} · {quote.concept} · Total {formatPrice(quote.total)} · Vigente hasta el {formatDate(quote.validUntil)} · {QUOTE_STATUS_LABELS[quote.status]}
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.charges.length > 0 && (
        <section>
          <h3 className="mb-2 break-after-avoid text-base font-semibold">Cobros ({data.charges.length})</h3>
          <ul className="flex flex-col gap-1 rounded-lg border p-4 wrap-anywhere tabular-nums">
            {data.charges.map((charge) => (
              <li key={charge.folio}>
                {dateTime(charge.createdAt)} · {charge.concept} · Total {formatPrice(charge.total)} · Pagado {formatPrice(charge.paid)}{charge.cancelled && ' · Cancelado'}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3 className="mb-2 break-after-avoid text-base font-semibold">Citas ({data.appointments.length})</h3>
        {data.appointments.length === 0 ? (
          <p className="text-muted-foreground">Sin citas registradas.</p>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead className="text-muted-foreground">
              <tr className="border-b">
                <th className="py-2 pr-3 font-normal">Fecha</th>
                <th className="py-2 pr-3 font-normal">Médico</th>
                <th className="py-2 pr-3 font-normal">Motivo</th>
                <th className="py-2 font-normal">Estado</th>
              </tr>
            </thead>
            <tbody>
              {data.appointments.map((appointment, index) => (
                <tr key={index} className="break-inside-avoid border-b align-top">
                  <td className="py-2 pr-3 tabular-nums">{dateTime(appointment.startsAt)}</td>
                  <td className="py-2 pr-3">{doctorName(appointment.provider)} · {appointment.provider.specialty}</td>
                  <td className="py-2 pr-3">{appointment.reason ?? '—'}</td>
                  <td className="py-2">
                    {APPOINTMENT_STATUS_LABELS[appointment.status as AppointmentStatusName] ?? appointment.status}
                    {appointment.cancellationReason && (
                      <span className="block text-muted-foreground">{appointment.cancellationReason}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {data.arcoRequests.length > 0 && (
        <section>
          <h3 className="mb-2 break-after-avoid text-base font-semibold">Solicitudes de derechos ARCO</h3>
          <ul className="flex flex-col divide-y rounded-lg border">
            {data.arcoRequests.map((request, index) => (
              <li key={index} className="flex flex-wrap justify-between gap-2 px-4 py-2">
                <span>{ARCO_REQUEST_TYPE_LABELS[request.type]} · recibida el {formatDate(request.receivedOn)}</span>
                <span className="text-muted-foreground">
                  {ARCO_REQUEST_STATUS_LABELS[request.status]}
                  {request.resolvedAt && ` el ${dateTime(request.resolvedAt)}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-xs text-muted-foreground">
        El expediente clínico se conserva al menos 5 años conforme a la NOM-004-SSA3-2012.
      </p>
    </Sheet>
  );

  return (
    <SheetLayout
      back={patient.deletedAt ? { href: '/solicitudes-arco', label: 'Solicitudes ARCO' } : { href: `/pacientes/${patient.id}`, label: 'Ficha del paciente' }}
      title="Datos personales del paciente" reference="Copia para atender el derecho de acceso"
      facts={
        <Facts>
          <Fact label="Paciente">{patient.firstName} {patient.lastName}</Fact>
          <Fact label="Número de expediente">{formatRecordNumber(patient.recordNumber)}</Fact>
          <Fact label="Generada">{dateTime(data.generatedAt)}</Fact>
          {patient.deletedAt && <Fact label="Dado de baja">{dateTime(patient.deletedAt)}</Fact>}
        </Facts>
      }
      paper={paper}>
      {data.files.length > 0 && (
        <Section title={`Archivos adjuntos (${data.files.length})`} description="No salen en la impresión: ábrelos para entregar una copia de cada uno.">
          <ul className="divide-y border-y">
            {data.files.map((file) => (
              <li key={file.id}>
                <a href={fileHref(patient.id, file.id)} target="_blank" rel="noreferrer" className="flex min-h-11 items-start gap-2 py-2.5 underline-offset-3 hover:underline">
                  <FileTextIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                  <span className="min-w-0">
                    <span className="block font-medium wrap-anywhere">{file.name}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums">{PATIENT_FILE_CATEGORY_LABELS[file.category]} · {formatBytes(file.sizeBytes)}{file.removedAt && ' · quitado de la ficha'}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </SheetLayout>
  );
}
