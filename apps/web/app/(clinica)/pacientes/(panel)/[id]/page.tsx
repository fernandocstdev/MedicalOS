import { ChevronLeftIcon, FileDownIcon, HistoryIcon, ScrollTextIcon } from 'lucide-react';
import Link from 'next/link';
import { AGENDA_ROLES, ARCO_REQUEST_TYPE_LABELS, ARCO_ROLES, AUDIT_ROLES, hasRole, MEDICAL_INFO_ROLES, PATIENT_DELETE_ROLES, ENCOUNTER_WRITE_ROLES, BILLING_READ_ROLES, BILLING_WRITE_ROLES, QUOTE_ROLES, TAG_ADMIN_ROLES } from '@medicalos/types';
import { ChargeList } from '@/components/charge-list';
import { QuoteList } from '@/components/quote-list';
import { DocumentList } from '@/components/document-list';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { ArcoStatusChip, DeadlineChip } from '@/components/arco-status';
import { AllergyChip } from '@/components/allergy-chip';
import { Fact, Facts, Section } from '@/components/section';
import { TagChip } from '@/components/tag-chip';
import { Button } from '@/components/ui/button';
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
import { ageSexText, formatDate, formatPhone, MARITAL_STATUS_LABELS, type PatientTag } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { OpenEncounterButton } from '../../../consultas/open-button';
import { DeletePatientButton } from '../../[id]/delete-button';
import { DentalCard } from '../../[id]/dental-card';
import { AllEncounters, RecentEncounters } from '../../[id]/encounters';
import { EvolutionSection } from '../../[id]/evolution';
import { FilesCard } from '../../[id]/files-card';
import { loadPatient } from '../../[id]/load';
import { MedicalSummary } from '../../[id]/medical-summary';
import { PatientPhoto } from '../../[id]/patient-photo';
import { PatientTags } from '../../[id]/patient-tags';
import { RecordTabs, type RecordTab } from '../../[id]/record-tabs';
import { PanelLink } from '../../panel-link';

const RECENT_CHARGES = 10;
const OPEN_STATUSES: AppointmentStatus[] = ['PENDING', 'CONFIRMED', 'WAITING', 'IN_PROGRESS'];

export default async function PatientPage(props: PageProps<'/pacientes/[id]'>) {
  const { id } = await props.params;
  const [patient, me] = await Promise.all([loadPatient(id), getMe()]);
  const timeZone   = me.tenant.timezone;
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
  const today = todayIn(timeZone);
  // Instantes (aceptación, oposición, alta) → fecha en la zona de la clínica, no en UTC
  const localDay = (iso: string) => formatDate(localDateOf(iso, timeZone));
  const now = Date.now();
  // Próximas: las que siguen abiertas y no han terminado (la más cercana arriba); el resto es historial
  const upcoming = appointments
    .filter((a) => Date.parse(a.endsAt) >= now && OPEN_STATUSES.includes(a.status))
    .reverse();
  const past     = appointments.filter((a) => !upcoming.includes(a)).slice(0, 10);

  // Lo que falta se omite, salvo lo que la clínica debe tener
  const details = [
    ['Expediente', String(patient.recordNumber).padStart(5, '0')],
    ['Fecha de nacimiento', formatDate(patient.dateOfBirth)],
    ['Teléfono', formatPhone(patient.phone)],
    ['Correo', patient.email],
    ['CURP', patient.curp],
    ['Estado civil', patient.maritalStatus && MARITAL_STATUS_LABELS[patient.maritalStatus]],
    ['Ocupación', patient.occupation],
    ['Domicilio', patient.address],
    ['Contacto de emergencia', emergencyText(patient.emergencyContact)],
    ['Aviso de privacidad', patient.consentGivenAt ? `Aceptado el ${localDay(patient.consentGivenAt)}` : 'Sin registro'],
    ['Recordatorios y avisos', patient.remindersOptOutAt ? `Se opuso el ${localDay(patient.remindersOptOutAt)}` : 'Los acepta'],
    ['Registrado', localDay(patient.createdAt)],
  ].filter((detail): detail is [string, string] => Boolean(detail[1]));

  const seesAudit  = hasRole(me.user.role, AUDIT_ROLES);
  const canDelete  = hasRole(me.user.role, PATIENT_DELETE_ROLES);
  const managesTags = hasRole(me.user.role, TAG_ADMIN_ROLES);
  const attachments = <FilesCard patientId={patient.id} files={files} timeZone={timeZone} seesClinical={seesMedical} />;

  const appointmentsSection = usesAgenda && (
    <Section title="Citas">
      {appointments.length === 0 ? <p className="text-muted-foreground">Sin citas registradas.</p> : (
        <div className="flex flex-col gap-4">
          {([['Próximas', upcoming], ['Anteriores', past]] as const).map(([label, items]) => items.length > 0 && (
            <div key={label}>
              <h3 className="text-xs text-muted-foreground">{label}</h3>
              <ul className="divide-y border-b">
                {items.map((appointment) => (
                  <li key={appointment.id}>
                    <Link href={`/agenda/citas/${appointment.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 hover:bg-muted/50">
                      <span>
                        {capitalize(formatAppointmentDate(appointment.startsAt, timeZone))}
                        <span className="text-muted-foreground"> · {doctorName(appointment.provider)}</span>
                      </span>
                      <AppointmentStatusChip status={appointment.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Section>
  );

  const tabs: RecordTab[] = [
    ...(medical ? [{
      id: 'resumen', label: 'Resumen', content: (
        <>
          <MedicalSummary patientId={patient.id} medical={medical} />
          {measures.length > 0 && <EvolutionSection groups={measures} timeZone={timeZone} />}
          <RecentEncounters records={specialtyRecords} timeZone={timeZone} />
        </>
      ),
    }, {
      id: 'consultas', label: 'Consultas', content: (
        <>
          <AllEncounters records={specialtyRecords} timeZone={timeZone} />
          {appointmentsSection}
          {dentalEntries.length > 0 && (
            <DentalCard patientId={patient.id} entries={dentalEntries} files={files.filter(({ tooth }) => tooth !== null)} timeZone={timeZone}
              initialView={defaultDentition(patient.dateOfBirth, today, dentalEntries.filter(({ closedAt }) => closedAt === null))} />
          )}
          {documents.length > 0 && <Section title="Documentos emitidos"><DocumentList documents={documents} timeZone={timeZone} /></Section>}
          {attachments}
        </>
      ),
    }] : []),
    {
      id: 'datos', label: 'Datos', content: (
        <>
          <Section title="Datos generales" action={<Button asChild variant="ghost" size="sm" className="-mr-2.5"><Link href={`/pacientes/${patient.id}/editar`}>Editar</Link></Button>}>
            <Facts>{details.map(([label, text]) => <Fact key={label} label={label}>{text}</Fact>)}</Facts>
          </Section>

          {(tags.length > 0 || managesTags) && (
            <Section title="Etiquetas">
              <PatientTags key={patient.tags.map(({ id: tagId }) => tagId).join()} patientId={patient.id} tags={patient.tags} catalog={tags} canManage={managesTags} />
            </Section>
          )}

          {medical && (
            <Section title="Antecedentes" action={<Button asChild variant="ghost" size="sm" className="-mr-2.5"><Link href={`/pacientes/${patient.id}/antecedentes`}>{medical.history ? 'Editar' : 'Capturar'}</Link></Button>}>
              {historyRows(medical).length === 0 ? <p className="text-muted-foreground">Sin antecedentes capturados.</p> : (
                <Facts>{historyRows(medical).map(([label, text]) => <Fact key={label} label={label}><span className="whitespace-pre-line">{text}</span></Fact>)}</Facts>
              )}
              {medical.history && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Actualizados el {localDay(medical.history.updatedAt)}
                  {medical.history.updatedBy && ` por ${medical.history.updatedBy.firstName} ${medical.history.updatedBy.lastName}`}
                </p>
              )}
            </Section>
          )}

          {!medical && attachments}

          {(quotes.length > 0 || makesQuotes) && (
            <Section title="Presupuestos dentales" action={makesQuotes && <Button asChild variant="ghost" size="sm" className="-mr-2.5"><Link href={`/pacientes/${patient.id}/presupuestos/nuevo`}>Nuevo presupuesto</Link></Button>}>
              {quotes.length === 0 ? <p className="text-muted-foreground">Sin presupuestos.</p> : <QuoteList quotes={quotes} timeZone={timeZone} />}
            </Section>
          )}

          {seesBilling && (
            <Section title="Cobros" action={
              <span className="-mr-2.5 flex gap-1">
                {charges.length > 0 && <Button asChild variant="ghost" size="sm"><PanelLink href={`/pacientes/${patient.id}/pagos`}>Historial de pagos</PanelLink></Button>}
                {hasRole(me.user.role, BILLING_WRITE_ROLES) && <Button asChild variant="ghost" size="sm"><Link href={`/cobros/nuevo?paciente=${patient.id}`}>Cobrar</Link></Button>}
              </span>
            }>
              {charges.length === 0 ? <p className="text-muted-foreground">Sin cobros.</p> : <ChargeList charges={charges.slice(0, RECENT_CHARGES)} timeZone={timeZone} />}
              {charges.length > RECENT_CHARGES && (
                <p className="mt-2 text-xs text-muted-foreground">Se muestran los {RECENT_CHARGES} más recientes; el resto está en el historial de pagos.</p>
              )}
            </Section>
          )}

          {handlesArco && (
            <Section title="Privacidad (derechos ARCO)" action={<Button asChild variant="ghost" size="sm" className="-mr-2.5"><Link href={`/solicitudes-arco/nueva?paciente=${patient.id}`}>Registrar solicitud</Link></Button>}>
              {arcoRequests.length === 0 ? <p className="text-muted-foreground">Sin solicitudes ARCO.</p> : (
                <ul className="divide-y border-b">
                  {arcoRequests.map((request) => (
                    <li key={request.id}>
                      <Link href={`/solicitudes-arco/${request.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 hover:bg-muted/50">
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
            </Section>
          )}

          {(seesMedical || seesAudit || handlesArco || canDelete) && (
            <Section title="Expediente">
              <div className="-mx-3.5 flex flex-wrap gap-1">
                {handlesArco && <Button asChild variant="ghost"><Link href={`/pacientes/${patient.id}/datos`}><FileDownIcon strokeWidth={1.75} />Datos del paciente</Link></Button>}
                {seesMedical && <Button asChild variant="ghost"><PanelLink href={`/pacientes/${patient.id}/cambios`}><HistoryIcon strokeWidth={1.75} />Historial de cambios</PanelLink></Button>}
                {seesAudit && <Button asChild variant="ghost"><Link href={`/configuracion/bitacora?patientId=${patient.id}`}><ScrollTextIcon strokeWidth={1.75} />Quién la ha visto</Link></Button>}
                {canDelete && <DeletePatientButton id={patient.id} />}
              </div>
            </Section>
          )}
        </>
      ),
    },
    // Quien no ve consultas tiene aquí solo sus citas
    ...(!medical && appointmentsSection ? [{ id: 'citas', label: 'Citas', content: appointmentsSection }] : []),
  ];

  return (
    // La lista queda a la izquierda desde 1280 px (patients-panel.tsx)
    <article className="relative h-full overflow-y-auto px-4 pt-3 pb-10 sm:px-6 md:px-8 xl:px-11 xl:pt-8">
      <div className="mx-auto flex max-w-170 flex-col gap-6.5">
        <div className="flex flex-col gap-3">
          <Button asChild variant="ghost" size="sm" className="-ml-2.5 self-start text-foreground xl:hidden"><Link href="/pacientes"><ChevronLeftIcon />Pacientes</Link></Button>
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <PatientPhoto key={patient.id} patientId={patient.id} firstName={patient.firstName} lastName={patient.lastName} hasPhoto={patient.hasPhoto} photoUrl={patient.photoUrl ?? null} />
              <div className="min-w-0">
                <h1 className="text-2xl font-semibold tracking-[-0.02em] text-balance wrap-anywhere">{patient.firstName} {patient.lastName}</h1>
                <p className="text-muted-foreground tabular-nums">{ageSexText(patient)}. Expediente {String(patient.recordNumber).padStart(5, '0')}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:flex-1">
              {usesAgenda && (
                <Button asChild variant={me.user.providerId ? 'outline' : 'default'}><Link href={`/agenda/citas/nueva?paciente=${patient.id}`}>Agendar cita</Link></Button>
              )}
              {me.user.providerId && <OpenEncounterButton target={{ patientId: patient.id }} label="Iniciar consulta" />}
            </div>
            {(patient.tags.length > 0 || (patient.allergyStatus === 'HAS' && !medical)) && (
              <div className="flex w-full flex-wrap items-center gap-1.5">
                {/* Quien ve el detalle lo tiene en Información médica */}
                {patient.allergyStatus === 'HAS' && !medical && <AllergyChip>Tiene alergias registradas</AllergyChip>}
                {patient.tags.map((tag) => <TagChip key={tag.id} name={tag.name} color={tag.color} />)}
              </div>
            )}
          </header>
        </div>
        <RecordTabs tabs={tabs} />
      </div>
    </article>
  );
}

function emergencyText(contact: { name: string | null; relationship: string | null; phone: string | null }): string {
  const name = [contact.name, contact.relationship && `(${contact.relationship})`].filter(Boolean).join(' ');
  return [name, contact.phone && formatPhone(contact.phone)].filter(Boolean).join(' · ');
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

