import { ArrowLeftIcon, PrinterIcon, TriangleAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DOCUMENT_TYPE_LABELS, DOCUMENT_TYPES, ENCOUNTER_ROLES, hasRole, isClinicalFile, isDentalSpecialty } from '@medicalos/types';
import { DocumentList } from '@/components/document-list';
import { ConfidentialChip, EncounterStatusChip } from '@/components/encounter-status';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { doctorName, formatAppointmentDate, formatDateTime, localDateOf, nextAppointment, type Appointment } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { formatFolio, type DocumentSummary, type PendingStudyOrder } from '@/lib/documents';
import { diagnosisText, NOTE_FIELDS, type Encounter, type EncounterNote, type FrequentDiagnosis, type NoteTemplate } from '@/lib/encounters';
import type { PatientFile } from '@/lib/files';
import { STATUS_TEXT, type MedicalRecord } from '@/lib/medical-record';
import { defaultDentition } from '@/lib/dental';
import { formSections, type EncounterForm } from '@/lib/specialty-form';
import { ageText, formatDate, SEX_LABELS } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { AddendumForm } from './addendum-form';
import { EncounterFilesCard } from './encounter-files-card';
import { NoteForm } from './note-form';
import { OdontogramCard } from './odontogram-card';
import { VitalsCard } from './vitals-card';

/** `null`: sin permiso para leerla (confidencial o rol sin acceso). */
async function loadEncounter(id: string): Promise<Encounter | null> {
  try {
    return await apiFetch<Encounter>(`/encounters/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    if (error instanceof ApiError && error.status === 403) return null;
    throw error;
  }
}

export default async function EncounterPage(props: PageProps<'/consultas/[id]'>) {
  const { id } = await props.params;
  const me = await getMe();
  const encounter = hasRole(me.user.role, ENCOUNTER_ROLES) ? await loadEncounter(id) : null;
  if (!encounter) {
    return <Alert variant="destructive"><AlertDescription>No tienes permiso para ver esta consulta.</AlertDescription></Alert>;
  }
  const timeZone = me.tenant.timezone;
  const { patient, provider, specialty, note, can } = encounter;
  const issues = provider.id === me.user.providerId;
  const closes = issues && encounter.status === 'SIGNED';
  const [medical, documents, files, frequent, templates, studies, appointments] = await Promise.all([
    apiFetch<MedicalRecord>(`/patients/${patient.id}/medical`),
    note ? apiFetch<DocumentSummary[]>(`/encounters/${encounter.id}/documents`) : Promise.resolve([]),
    apiFetch<PatientFile[]>(`/patients/${patient.id}/files`),
    can.edit ? apiFetch<FrequentDiagnosis[]>('/encounters/frequent-diagnoses') : Promise.resolve([]),
    can.edit ? apiFetch<NoteTemplate[]>('/note-templates') : Promise.resolve([]),
    can.edit ? apiFetch<PendingStudyOrder[]>(`/study-orders/pending?${new URLSearchParams({ patientId: patient.id })}`) : Promise.resolve([]),
    closes ? apiFetch<Appointment[]>(`/appointments?${new URLSearchParams({ patientId: patient.id })}`) : Promise.resolve([]),
  ]);
  // Lo pedido en consultas anteriores; lo de esta ya está en Documentos
  const awaited = studies.filter((order) => order.encounterId !== encounter.id);
  const next    = nextAppointment(appointments, provider.id);
  const service = appointments.find(({ id: appointmentId }) => appointmentId === encounter.appointment?.id)?.service;

  return (
    <div className="max-w-4xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href={`/pacientes/${patient.id}`}><ArrowLeftIcon /> Ficha del paciente</Link>
      </Button>
      <PageHeader
        title={`${patient.firstName} ${patient.lastName}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {ageText(patient.dateOfBirth)} · {SEX_LABELS[patient.sex]} · {specialty.name} con {doctorName(provider)} · {formatDateTime(encounter.date, timeZone)}
            <EncounterStatusChip status={encounter.status} />
            {specialty.confidential && <ConfidentialChip />}
          </span>
        }
        actions={
          <>
            {encounter.appointment && <Button asChild variant="outline"><Link href={`/agenda/citas/${encounter.appointment.id}`}>Ver cita</Link></Button>}
            {note && encounter.status === 'SIGNED' && <Button asChild variant="outline"><Link href={`/consultas/${encounter.id}/imprimir`}><PrinterIcon /> Imprimir</Link></Button>}
          </>
        }
      />

      <div className="flex flex-col gap-4">
        <PatientContext medical={medical} />
        {awaited.length > 0 && <AwaitedStudies orders={awaited} timeZone={timeZone} />}
        <VitalsCard encounterId={encounter.id} vitalSigns={encounter.vitalSigns} canRecord={can.recordVitals} timeZone={timeZone} />

        {encounter.dentalChart && (
          <OdontogramCard encounterId={encounter.id} chart={encounter.dentalChart} canEdit={can.edit}
            initialView={defaultDentition(patient.dateOfBirth, encounter.date, encounter.dentalChart.entries)} />
        )}

        {note && (can.edit ? (
          <NoteForm encounterId={encounter.id} note={note} form={encounter.form} specialty={specialty.name} frequent={frequent} templates={templates}
            previous={encounter.previous && { id: encounter.previous.id, label: `${formatDateTime(encounter.previous.date, timeZone)} con ${doctorName(encounter.previous.provider)}` }} />
        ) : <ReadOnlyNote note={note} form={encounter.form} specialty={specialty.name} />)}
        {!note && <p className="text-sm text-muted-foreground">La nota de la consulta solo la ven el médico y el administrador.</p>}

        {encounter.signedAt && encounter.signedBy && (
          <p className="text-sm text-muted-foreground">
            Firmada por {encounter.signedBy.firstName} {encounter.signedBy.lastName}, cédula {encounter.licenseNumber}, el {formatDateTime(encounter.signedAt, timeZone)}.
          </p>
        )}

        {closes && (
          <section aria-labelledby="next-title" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-sm">
            <div className="flex flex-col gap-1">
              <h2 id="next-title" className="text-base font-medium">Siguiente cita</h2>
              <p className="text-muted-foreground first-letter:uppercase">
                {next ? formatAppointmentDate(next.startsAt, timeZone) : 'El paciente no tiene otra cita contigo.'}
              </p>
            </div>
            {next
              ? <Button asChild variant="outline"><Link href={`/agenda/citas/${next.id}`}>Ver siguiente cita</Link></Button>
              : (
                <Button asChild>
                  <Link href={`/agenda/citas/nueva?${new URLSearchParams({ medico: provider.id, paciente: patient.id, ...(service && { servicio: service.id }), consulta: encounter.id })}`}>
                    Agendar siguiente cita
                  </Link>
                </Button>
              )}
          </section>
        )}

        <EncounterFilesCard patientId={patient.id} encounter={encounter} dental={isDentalSpecialty(specialty.name)} timeZone={timeZone}
          files={files.filter((file) => file.encounter?.id === encounter.id)}
          unplaced={files.filter((file) => !file.encounter && isClinicalFile(file.category))} />

        {note && (
          <Card>
            <CardHeader><CardTitle>Documentos</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-4">
              <DocumentList documents={documents} timeZone={timeZone} />
              {issues && (
                <nav aria-label="Emitir documento" className="flex flex-wrap gap-2">
                  {DOCUMENT_TYPES.map((type) => (
                    <Button key={type} asChild variant="outline" size="sm">
                      <Link href={`/consultas/${encounter.id}/documentos/nuevo?tipo=${type}`}>{DOCUMENT_TYPE_LABELS[type]}</Link>
                    </Button>
                  ))}
                </nav>
              )}
            </CardContent>
          </Card>
        )}

        {note && encounter.status === 'SIGNED' && (encounter.addenda.length > 0 || can.amend) && (
          <Card>
            <CardHeader><CardTitle>Adendas</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-4">
              {encounter.addenda.length > 0 && (
                <ul className="flex flex-col divide-y">
                  {encounter.addenda.map((addendum) => (
                    <li key={addendum.id} className="py-3 text-sm first:pt-0 last:pb-0">
                      <p className="font-medium">{addendum.reason}</p>
                      <p className="whitespace-pre-line">{addendum.content}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatDateTime(addendum.createdAt, timeZone)} · {addendum.author.firstName} {addendum.author.lastName}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {can.amend && <AddendumForm encounterId={encounter.id} />}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

/** Lo que conviene tener a la vista al atender: alergias, medicamentos y enfermedades crónicas. */
function PatientContext({ medical }: { medical: MedicalRecord }) {
  const { allergies, medications, history } = medical;
  const rows: [string, string][] = [
    ['Alergias', allergies.length > 0 ? allergies.map((a) => a.substance).join(', ') : STATUS_TEXT.allergies[medical.allergyStatus === 'NONE' ? 'NONE' : 'UNKNOWN']],
    ['Medicamentos actuales', medications.length > 0
      ? medications.map((m) => [m.name, m.dosage].filter(Boolean).join(' ')).join(', ')
      : STATUS_TEXT.medications[medical.medicationStatus === 'NONE' ? 'NONE' : 'UNKNOWN']],
    ['Enfermedades crónicas', history?.chronicConditions ?? '—'],
  ];
  return (
    <dl className="grid gap-x-6 gap-y-3 rounded-xl border bg-card p-4 text-sm sm:grid-cols-3">
      {rows.map(([label, text]) => {
        const alert = label === 'Alergias' && allergies.length > 0;
        return (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className={alert ? 'mt-0.5 flex w-fit items-center gap-1.5 rounded-xl bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground' : 'whitespace-pre-line'}>
              {alert && <TriangleAlertIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />}{text}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Estudios que se pidieron antes y siguen sin resultado: el paciente suele traerlos a esta consulta. */
function AwaitedStudies({ orders, timeZone }: { orders: PendingStudyOrder[]; timeZone: string }) {
  return (
    <section aria-labelledby="awaited-title" className="flex flex-col gap-2 rounded-xl border bg-card p-4 text-sm">
      <h2 id="awaited-title" className="text-base font-medium">Estudios sin resultado</h2>
      <ul className="flex flex-col gap-1">
        {orders.map(({ id, folio, issuedAt, missing }) => (
          <li key={id} className="wrap-anywhere">
            {missing.join(', ')}{' '}
            <Link href={`/documentos/${id}`} className="link tabular-nums">Orden {formatFolio(folio)}, {formatDate(localDateOf(issuedAt, timeZone))}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReadOnlyNote({ note, form, specialty }: { note: EncounterNote; form: EncounterForm | null; specialty: string }) {
  const sections = form ? formSections(form) : [];
  return (
    <Card>
      <CardHeader><CardTitle>Nota de la consulta</CardTitle></CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-4">
          {NOTE_FIELDS.map(({ name, label }) => note[name] && (
            <div key={name}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="whitespace-pre-line">{note[name]}</dd>
            </div>
          ))}
          {note.diagnoses.length > 0 && (
            <div>
              <dt className="text-sm text-muted-foreground">Diagnósticos</dt>
              {note.diagnoses.map((item, index) => (
                <dd key={index}>{diagnosisText(item)}{item.isPrimary && <span className="text-muted-foreground"> · Principal</span>}</dd>
              ))}
            </div>
          )}
        </dl>
        {sections.length > 0 && (
          <section aria-labelledby="specialty-form" className="mt-5 flex flex-col gap-5 border-t pt-5">
            <h3 id="specialty-form" className="font-medium">{specialty}</h3>
            {sections.map(({ title, rows }, index) => (
              <div key={index}>
                <h4 className="mb-2 text-sm font-medium text-muted-foreground">{title}</h4>
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {rows.map(([label, text], i) => (
                    <div key={i} className={text.length > 60 ? 'sm:col-span-full' : undefined}>
                      <dt className="text-sm text-muted-foreground">{label}</dt>
                      <dd className="break-words whitespace-pre-line tabular-nums">{text}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </section>
        )}
      </CardContent>
    </Card>
  );
}
