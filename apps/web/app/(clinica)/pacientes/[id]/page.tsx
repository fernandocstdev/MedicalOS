import { ArrowLeftIcon, FileDownIcon, HistoryIcon, ScrollTextIcon, TriangleAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { AGENDA_ROLES, ARCO_REQUEST_TYPE_LABELS, ARCO_ROLES, AUDIT_ROLES, hasRole, MEDICAL_INFO_ROLES, PATIENT_DELETE_ROLES, ENCOUNTER_WRITE_ROLES, BILLING_READ_ROLES, BILLING_WRITE_ROLES, QUOTE_ROLES, TAG_ADMIN_ROLES } from '@medicalos/types';
import { ChargeList } from '@/components/charge-list';
import { QuoteList } from '@/components/quote-list';
import { DocumentList } from '@/components/document-list';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { ArcoStatusChip, DeadlineChip } from '@/components/arco-status';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { capitalize, doctorName, formatAppointmentDate, localDateOf, todayIn, type Appointment, type AppointmentStatus } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import type { ArcoRequest } from '@/lib/arco';
import {
  BLOOD_TYPE_LABELS, HISTORY_TEXT_FIELDS, OBSTETRIC_FIELDS, SUBSTANCE_USE_LABELS, type MedicalRecord,
} from '@/lib/medical-record';
import type { ChargeSummary } from '@/lib/billing';
import type { DocumentSummary } from '@/lib/documents';
import type { QuoteSummary } from '@/lib/quotes';
import type { PatientFile } from '@/lib/files';
import { defaultDentition, type DentalEntry } from '@/lib/dental';
import type { SpecialtyRecord } from '@/lib/encounters';
import { measureGroups, type Evolution } from '@/lib/evolution';
import { ageText, formatDate, formatPhone, formatRecordNumber, MARITAL_STATUS_LABELS, SEX_LABELS, type PatientTag } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { OpenEncounterButton } from '../../consultas/open-button';
import { DeletePatientButton } from './delete-button';
import { DentalCard } from './dental-card';
import { EncountersCard } from './encounters-card';
import { EvolutionCard } from './evolution-card';
import { FilesCard } from './files-card';
import { loadPatient } from './load';
import { AllergiesCard, MedicationsCard } from './medical-lists';
import { PatientPhoto } from './patient-photo';
import { PatientTags } from './patient-tags';

const RECENT_CHARGES = 10;
const OPEN_STATUSES: AppointmentStatus[] = ['PENDING', 'CONFIRMED', 'WAITING', 'IN_PROGRESS'];

export default async function PatientPage(props: PageProps<'/pacientes/[id]'>) {
  const { id } = await props.params;
  const [patient, me] = await Promise.all([loadPatient(id), getMe()]);
  const usesAgenda = hasRole(me.user.role, AGENDA_ROLES);
  const handlesArco = hasRole(me.user.role, ARCO_ROLES);
  const seesMedical = hasRole(me.user.role, MEDICAL_INFO_ROLES);
  const seesBilling   = hasRole(me.user.role, BILLING_READ_ROLES);
  const seesQuotes    = hasRole(me.user.role, QUOTE_ROLES);
  const seesDocuments = hasRole(me.user.role, ENCOUNTER_WRITE_ROLES);
  const [appointments, arcoRequests, medical, specialtyRecords, documents, charges, tags, files, dentalEntries, evolution, quotes] = await Promise.all([
    usesAgenda
      ? apiFetch<Appointment[]>(`/appointments?${new URLSearchParams({ patientId: patient.id })}`)
      : Promise.resolve([]),
    handlesArco
      ? apiFetch<ArcoRequest[]>(`/arco-requests?${new URLSearchParams({ patientId: patient.id })}`)
      : Promise.resolve([]),
    seesMedical ? apiFetch<MedicalRecord>(`/patients/${encodeURIComponent(patient.id)}/medical`) : Promise.resolve(null),
    seesMedical ? apiFetch<SpecialtyRecord[]>(`/patients/${encodeURIComponent(patient.id)}/encounters`) : Promise.resolve([]),
    seesDocuments ? apiFetch<DocumentSummary[]>(`/patients/${encodeURIComponent(patient.id)}/documents`) : Promise.resolve([]),
    seesBilling ? apiFetch<ChargeSummary[]>(`/charges?${new URLSearchParams({ patientId: patient.id })}`) : Promise.resolve([]),
    apiFetch<PatientTag[]>('/patient-tags'),
    apiFetch<PatientFile[]>(`/patients/${encodeURIComponent(patient.id)}/files`),
    seesDocuments ? apiFetch<DentalEntry[]>(`/patients/${encodeURIComponent(patient.id)}/dental-chart`) : Promise.resolve([]),
    seesMedical ? apiFetch<Evolution>(`/patients/${encodeURIComponent(patient.id)}/evolution`) : Promise.resolve(null),
    seesQuotes ? apiFetch<QuoteSummary[]>(`/patients/${encodeURIComponent(patient.id)}/quotes`) : Promise.resolve([]),
  ]);
  // El administrador, solo si el paciente ya tiene algo dental: la clínica puede no tener dentistas
  const makesQuotes = me.user.isDentist || (me.user.role === 'CLINIC_ADMIN' && (dentalEntries.length > 0 || quotes.length > 0));
  const measures = evolution ? measureGroups(evolution) : [];
  const today = todayIn(me.tenant.timezone);
  // Instantes (aceptación, oposición, alta) → fecha en la zona de la clínica, no en UTC
  const localDay = (iso: string) => formatDate(localDateOf(iso, me.tenant.timezone));
  const now = Date.now();
  // Próximas: las que siguen abiertas y no han terminado (la más cercana arriba); el resto es historial
  const upcoming = appointments
    .filter((a) => Date.parse(a.endsAt) >= now && OPEN_STATUSES.includes(a.status))
    .reverse();
  const past     = appointments.filter((a) => !upcoming.includes(a)).slice(0, 10);

  const details = [
    ['Fecha de nacimiento', formatDate(patient.dateOfBirth)],
    ['Teléfono', formatPhone(patient.phone)],
    ['Correo', patient.email ?? '—'],
    ['CURP', patient.curp ?? '—'],
    ['Estado civil', patient.maritalStatus ? MARITAL_STATUS_LABELS[patient.maritalStatus] : '—'],
    ['Ocupación', patient.occupation ?? '—'],
    ['Domicilio', patient.address ?? '—'],
    ['Contacto de emergencia', emergencyText(patient.emergencyContact)],
    ['Aviso de privacidad', patient.consentGivenAt ? `Aceptado el ${localDay(patient.consentGivenAt)}` : 'Sin registro'],
    ['Recordatorios y avisos', patient.remindersOptOutAt ? `Se opuso el ${localDay(patient.remindersOptOutAt)}` : 'Los acepta'],
    ['Registrado', localDay(patient.createdAt)],
  ] as const;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/pacientes"><ArrowLeftIcon /> Pacientes</Link>
      </Button>
      <PageHeader
        media={<PatientPhoto patientId={patient.id} firstName={patient.firstName} lastName={patient.lastName} hasPhoto={patient.hasPhoto} photoUrl={patient.photoUrl ?? null} />}
        title={`${patient.firstName} ${patient.lastName}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{formatRecordNumber(patient.recordNumber)}</span> · {ageText(patient.dateOfBirth)} · {SEX_LABELS[patient.sex]}
            {patient.allergyStatus === 'HAS' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                <TriangleAlertIcon aria-hidden className="size-3.5" strokeWidth={1.75} />
                {medical ? `Alergias: ${medical.allergies.map((a) => a.substance).join(', ')}` : 'Tiene alergias registradas'}
              </span>
            )}
          </span>
        }
        actions={
          <>
            {me.user.providerId && <OpenEncounterButton target={{ patientId: patient.id }} label="Iniciar consulta" />}
            {usesAgenda && (
              <Button asChild variant={me.user.providerId ? 'outline' : 'default'}><Link href={`/agenda/citas/nueva?paciente=${patient.id}`}>Agendar cita</Link></Button>
            )}
            <Button asChild variant="outline"><Link href={`/pacientes/${patient.id}/editar`}>Editar</Link></Button>
            {hasRole(me.user.role, PATIENT_DELETE_ROLES) && <DeletePatientButton id={patient.id} />}
          </>
        }
      />

      <PatientTags key={patient.tags.map(({ id: tagId }) => tagId).join()} patientId={patient.id} tags={patient.tags} catalog={tags}
        canManage={hasRole(me.user.role, TAG_ADMIN_ROLES)} />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Datos generales</CardTitle>
          <div className="flex flex-wrap justify-end gap-1">
            {seesMedical && (
              <Button asChild variant="ghost" size="sm"><Link href={`/pacientes/${patient.id}/cambios`}><HistoryIcon /> Historial de cambios</Link></Button>
            )}
            {hasRole(me.user.role, AUDIT_ROLES) && (
              <Button asChild variant="ghost" size="sm"><Link href={`/configuracion/bitacora?patientId=${patient.id}`}><ScrollTextIcon /> Quién la ha visto</Link></Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {details.map(([label, text]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      {medical && (
        <section aria-labelledby="medical-title" className="mt-6 flex flex-col gap-4">
          <h2 id="medical-title" className="text-base font-semibold">Información médica</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <AllergiesCard patientId={patient.id} status={medical.allergyStatus} allergies={medical.allergies} />
            <MedicationsCard patientId={patient.id} status={medical.medicationStatus} medications={medical.medications} />
          </div>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>Antecedentes</CardTitle>
              <Button asChild variant="outline" size="sm">
                <Link href={`/pacientes/${patient.id}/antecedentes`}>{medical.history ? 'Editar' : 'Capturar'}</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {historyRows(medical).length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin antecedentes capturados.</p>
              ) : (
                <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                  {historyRows(medical).map(([label, text]) => (
                    <div key={label}>
                      <dt className="text-sm text-muted-foreground">{label}</dt>
                      <dd className="whitespace-pre-line">{text}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {medical.history && (
                <p className="mt-4 text-xs text-muted-foreground">
                  Actualizado el {localDay(medical.history.updatedAt)}
                  {medical.history.updatedBy && ` por ${medical.history.updatedBy.firstName} ${medical.history.updatedBy.lastName}`}
                </p>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {seesMedical && <EncountersCard records={specialtyRecords} timeZone={me.tenant.timezone} />}

      {measures.length > 0 && <EvolutionCard groups={measures} timeZone={me.tenant.timezone} />}

      {dentalEntries.length > 0 && (
        <DentalCard patientId={patient.id} entries={dentalEntries} files={files.filter(({ tooth }) => tooth !== null)} timeZone={me.tenant.timezone}
          initialView={defaultDentition(patient.dateOfBirth, today, dentalEntries.filter(({ closedAt }) => closedAt === null))} />
      )}

      {(quotes.length > 0 || makesQuotes) && (
        <Card className="mt-4">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>Presupuestos dentales</CardTitle>
            {makesQuotes && (
              <Button asChild variant="outline" size="sm"><Link href={`/pacientes/${patient.id}/presupuestos/nuevo`}>Nuevo presupuesto</Link></Button>
            )}
          </CardHeader>
          <CardContent>
            {quotes.length === 0 ? <p className="text-sm text-muted-foreground">Sin presupuestos.</p> : <QuoteList quotes={quotes} timeZone={me.tenant.timezone} />}
          </CardContent>
        </Card>
      )}

      {seesDocuments && documents.length > 0 && (
        <Card className="mt-4">
          <CardHeader><CardTitle>Documentos emitidos</CardTitle></CardHeader>
          <CardContent><DocumentList documents={documents} timeZone={me.tenant.timezone} /></CardContent>
        </Card>
      )}

      <FilesCard patientId={patient.id} files={files} timeZone={me.tenant.timezone} seesClinical={seesMedical} />

      {seesBilling && (
        <Card className="mt-4">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>Cobros</CardTitle>
            <span className="flex gap-1">
              {charges.length > 0 && (
                <Button asChild variant="ghost" size="sm"><Link href={`/pacientes/${patient.id}/pagos`}>Historial de pagos</Link></Button>
              )}
              {hasRole(me.user.role, BILLING_WRITE_ROLES) && (
                <Button asChild variant="outline" size="sm"><Link href={`/cobros/nuevo?paciente=${patient.id}`}>Cobrar</Link></Button>
              )}
            </span>
          </CardHeader>
          <CardContent>
            {charges.length === 0 ? <p className="text-sm text-muted-foreground">Sin cobros.</p> : <ChargeList charges={charges.slice(0, RECENT_CHARGES)} timeZone={me.tenant.timezone} />}
            {charges.length > RECENT_CHARGES && (
              <p className="mt-2 text-xs text-muted-foreground">Se muestran los {RECENT_CHARGES} más recientes; el resto está en el historial de pagos.</p>
            )}
          </CardContent>
        </Card>
      )}

      {usesAgenda && (
        <Card className="mt-4">
          <CardHeader><CardTitle>Citas</CardTitle></CardHeader>
          <CardContent>
            {appointments.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin citas registradas.</p>
            ) : (
              <div className="flex flex-col gap-4">
                {[['Próximas', upcoming], ['Anteriores', past]].map(([label, items]) =>
                  (items as Appointment[]).length > 0 && (
                    <section key={label as string}>
                      <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{label as string}</h3>
                      <ul className="flex flex-col divide-y">
                        {(items as Appointment[]).map((appointment) => (
                          <li key={appointment.id}>
                            <Link href={`/agenda/citas/${appointment.id}`}
                              className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-muted/50">
                              <span>
                                {capitalize(formatAppointmentDate(appointment.startsAt, me.tenant.timezone))}
                                <span className="text-muted-foreground"> · {doctorName(appointment.provider)}</span>
                              </span>
                              <AppointmentStatusChip status={appointment.status} />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {handlesArco && (
        <Card className="mt-4">
          <CardHeader><CardTitle>Privacidad (derechos ARCO)</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/pacientes/${patient.id}/datos`}><FileDownIcon /> Datos del paciente</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={`/solicitudes-arco/nueva?paciente=${patient.id}`}>Registrar solicitud ARCO</Link>
              </Button>
            </div>
            {arcoRequests.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin solicitudes ARCO.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {arcoRequests.map((request) => (
                  <li key={request.id}>
                    <Link href={`/solicitudes-arco/${request.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-muted/50">
                      <span>
                        {ARCO_REQUEST_TYPE_LABELS[request.type]}
                        <span className="text-muted-foreground"> · recibida el {formatDate(request.receivedOn)}</span>
                      </span>
                      <span className="flex flex-wrap gap-2">
                        {request.status === 'PENDING' && <DeadlineChip dueOn={request.dueOn} today={today} />}
                        <ArcoStatusChip status={request.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}

function emergencyText(contact: { name: string | null; relationship: string | null; phone: string | null }): string {
  const name = [contact.name, contact.relationship && `(${contact.relationship})`].filter(Boolean).join(' ');
  return [name, contact.phone && formatPhone(contact.phone)].filter(Boolean).join(' · ') || '—';
}

/** Antecedentes capturados, en el orden de la historia clínica; omite lo vacío. */
function historyRows({ history }: MedicalRecord): [string, string][] {
  if (!history) return [];
  const rows: [string, string | null][] = [
    ['Tipo de sangre', history.bloodType && BLOOD_TYPE_LABELS[history.bloodType]],
    ['Tabaquismo', history.smoking && SUBSTANCE_USE_LABELS[history.smoking]],
    ['Alcohol', history.alcohol && SUBSTANCE_USE_LABELS[history.alcohol]],
    ...HISTORY_TEXT_FIELDS.map(([field, label]) => [label, history[field]] as [string, string | null]),
  ];
  const obstetric = OBSTETRIC_FIELDS
    .filter(([field]) => history[field] !== null)
    .map(([field, label]) => `${label.replace(' (edad)', '')}: ${history[field]}`);
  if (obstetric.length > 0) rows.push(['Gineco-obstétricos', obstetric.join(' · ')]);
  rows.push(['Notas gineco-obstétricas', history.gynecoObstetricNotes], ['Observaciones', history.notes]);
  return rows.filter((row): row is [string, string] => Boolean(row[1]));
}

