import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { ENCOUNTER_ROLES, hasRole, isClinicalFile, isDentalSpecialty } from '@medicalos/types';
import { ContextLayout } from '@/components/context-layout';
import { DocumentList } from '@/components/document-list';
import { ConfidentialChip, EncounterStatusChip } from '@/components/encounter-status';
import { PersonAvatar } from '@/components/person-avatar';
import { Fact, Facts, Section } from '@/components/section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { doctorName, formatAppointmentDate, formatDateTime, initials, localDateOf, nextAppointment, type Appointment } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { formatFolio, type DocumentSummary, type PendingStudyOrder } from '@/lib/documents';
import { NOTE_FIELDS, type Encounter, type EncounterNote, type FrequentDiagnosis, type NoteTemplate } from '@/lib/encounters';
import type { PatientFile } from '@/lib/files';
import type { MedicalRecord } from '@/lib/medical-record';
import { defaultDentition } from '@/lib/dental';
import { formSections, type EncounterForm } from '@/lib/specialty-form';
import { ageSexText, formatDate } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { MedicalFacts } from '../../pacientes/[id]/medical-summary';
import { AddendumForm } from './addendum-form';
import { EncounterFilesCard } from './encounter-files-card';
import { NoteForm } from './note-form';
import { OdontogramCard } from './odontogram-card';
import { Vitals } from './vitals';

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
  const cancelled = encounter.status === 'CANCELLED';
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

  const byline  = encounter.previous && { id: encounter.previous.id, date: formatDateTime(encounter.previous.date, timeZone), provider: doctorName(encounter.previous.provider) };

  const identity = (
    <div className="flex items-center gap-3">
      <PersonAvatar initials={initials(patient)} className="size-11 text-lg" />
      <div className="min-w-0">
        <h1 className="text-lg font-semibold tracking-[-0.01em] wrap-anywhere">{patient.firstName} {patient.lastName}</h1>
        <p className="text-xs text-muted-foreground tabular-nums">
          {ageSexText(patient)}. Expediente {String(patient.recordNumber).padStart(5, '0')}. <Link href={`/pacientes/${patient.id}`} className="link">Ver ficha</Link>
        </p>
      </div>
    </div>
  );
  const about = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
      <p>{specialty.name} con {doctorName(provider)}, {formatDateTime(encounter.date, timeZone)}</p>
      {encounter.appointment && <Link href={`/agenda/citas/${encounter.appointment.id}`} className="link">Ver cita</Link>}
      {specialty.confidential && <ConfidentialChip />}
    </div>
  );
  const issue = note && issues && !cancelled && <Button asChild variant="outline"><Link href={`/consultas/${encounter.id}/documentos/nuevo`}>Emitir<span className="max-sm:sr-only"> documento</span></Link></Button>;
  const chart = encounter.dentalChart && (
    <OdontogramCard encounterId={encounter.id} chart={encounter.dentalChart} canEdit={can.edit}
      initialView={defaultDentition(patient.dateOfBirth, encounter.date, encounter.dentalChart.entries)} />
  );

  const aside = (
    <>
      <Section title="Antes de atender"><MedicalFacts medical={medical} /></Section>
      {awaited.length > 0 && <AwaitedStudies orders={awaited} timeZone={timeZone} />}
      <Vitals encounterId={encounter.id} vitalSigns={encounter.vitalSigns} canRecord={can.recordVitals} timeZone={timeZone} />
    </>
  );
  const after = (
    <>
      {note && encounter.addenda.length > 0 && (
        <Section title="Adendas">
          <ul className="divide-y border-b">
            {encounter.addenda.map((addendum) => (
              <li key={addendum.id} className="py-3 wrap-anywhere">
                <p className="font-medium">{addendum.reason}</p>
                <p className="whitespace-pre-line">{addendum.content}</p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {formatDateTime(addendum.createdAt, timeZone)} · {addendum.author.firstName} {addendum.author.lastName}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {note && <Section title="Documentos emitidos"><DocumentList documents={documents} timeZone={timeZone} /></Section>}
      <EncounterFilesCard patientId={patient.id} encounter={encounter} dental={isDentalSpecialty(specialty.name)} canAdd={!cancelled} timeZone={timeZone}
        files={files.filter((file) => file.encounter?.id === encounter.id)}
        unplaced={files.filter((file) => !file.encounter && isClinicalFile(file.category))} />
    </>
  );

  if (note && can.edit) {
    return (
      <NoteForm encounterId={encounter.id} patientId={patient.id} appointmentId={encounter.appointment?.id ?? null} note={note} form={encounter.form} specialty={specialty.name} frequent={frequent} templates={templates}
        previous={byline} timeZone={timeZone} identity={identity} actions={issue} about={about} chart={chart} after={after} aside={aside} />
    );
  }

  const nextHref = `/agenda/citas/nueva?${new URLSearchParams({ medico: provider.id, paciente: patient.id, ...(service && { servicio: service.id }), consulta: encounter.id })}`;
  return (
    <ContextLayout asideLabel="Contexto del paciente" identity={identity} aside={aside} asideFirst={!note} actions={
      <>
        <EncounterStatusChip status={encounter.status} />
        {note && encounter.status === 'SIGNED' && <Button asChild variant="outline"><Link href={`/consultas/${encounter.id}/imprimir`}>Imprimir</Link></Button>}
        {issue}
        {note && encounter.status === 'SIGNED' && can.amend && <AddendumForm encounterId={encounter.id} />}
      </>
    }>
      {closes && (
        <section aria-labelledby="next-title" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl bg-muted px-4 py-3">
          <div>
            <h2 id="next-title" className="font-semibold">Siguiente cita</h2>
            <p className="text-muted-foreground first-letter:uppercase">{next ? formatAppointmentDate(next.startsAt, timeZone) : 'El paciente no tiene otra cita contigo.'}</p>
          </div>
          {next
            ? <Button asChild variant="outline"><Link href={`/agenda/citas/${next.id}`}>Ver siguiente cita</Link></Button>
            : <Button asChild><Link href={nextHref}>Agendar siguiente cita</Link></Button>}
        </section>
      )}
      <div className="flex flex-col gap-4.5">
        {about}
        {encounter.cancelledAt && <p>Se canceló el {formatDateTime(encounter.cancelledAt, timeZone)}, antes de firmarse. No forma parte del expediente.</p>}
        {note
          ? <ReadOnlyNote note={note} form={encounter.form} specialty={specialty.name} chart={chart} />
          : <p className="text-muted-foreground">La nota de la consulta solo la ven el médico y el administrador.</p>}
        {encounter.signedAt && encounter.signedBy && (
          <p className="text-xs text-muted-foreground tabular-nums">
            Firmada por {encounter.signedBy.firstName} {encounter.signedBy.lastName}, cédula {encounter.licenseNumber}, el {formatDateTime(encounter.signedAt, timeZone)}.
          </p>
        )}
      </div>
      {after}
    </ContextLayout>
  );
}

/** Estudios que se pidieron antes y siguen sin resultado: el paciente suele traerlos a esta consulta. */
function AwaitedStudies({ orders, timeZone }: { orders: PendingStudyOrder[]; timeZone: string }) {
  return (
    <Section title="Estudios sin resultado">
      <ul className="flex flex-col gap-1">
        {orders.map(({ id, folio, issuedAt, missing }) => (
          <li key={id} className="wrap-anywhere">
            {missing.join(', ')}{' '}
            <Link href={`/documentos/${id}`} className="link tabular-nums">Orden {formatFolio(folio)}, {formatDate(localDateOf(issuedAt, timeZone))}</Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** La nota como quedó: los mismos campos, en gris. */
function ReadOnlyNote({ note, form, specialty, chart }: { note: EncounterNote; form: EncounterForm | null; specialty: string; chart: ReactNode }) {
  const sections = form ? formSections(form) : [];
  const text = ({ name, label }: (typeof NOTE_FIELDS)[number]) => note[name] && (
    <div key={name}>
      <h2 className="mb-1.5 text-xs text-muted-foreground">{label}</h2>
      <p className="rounded-lg bg-muted px-3 py-2 whitespace-pre-line wrap-anywhere">{note[name]}</p>
    </div>
  );
  const planIndex = NOTE_FIELDS.findIndex(({ name }) => name === 'plan');
  return (
    <>
      {NOTE_FIELDS.slice(0, planIndex).map(text)}
      {sections.length > 0 && (
        <Section title={specialty}>
          <div className="flex flex-col gap-4">
            {sections.map(({ title, rows }, index) => (
              <div key={index}>
                <h3 className="mb-1.5 text-xs text-muted-foreground">{title}</h3>
                <Facts>{rows.map(([label, value], i) => <Fact key={i} label={label}><span className="whitespace-pre-line">{value}</span></Fact>)}</Facts>
              </div>
            ))}
          </div>
        </Section>
      )}
      {chart}
      {note.diagnoses.length > 0 && (
        <div>
          <h2 className="text-xs text-muted-foreground">Diagnósticos</h2>
          <ul className="divide-y border-b">
            {note.diagnoses.map((item, index) => (
              <li key={index} className="flex min-h-9.5 items-center gap-3 py-2">
                <span className="min-w-0 flex-1 wrap-anywhere">{item.description}{item.isPrimary && note.diagnoses.length > 1 && <span className="text-muted-foreground"> · Principal</span>}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">{item.cie10Code}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {NOTE_FIELDS.slice(planIndex).map(text)}
    </>
  );
}
