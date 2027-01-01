import { ChevronLeftIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ENCOUNTER_WRITE_ROLES, hasRole } from '@medicalos/types';
import { Paper, PaperSection, PaperSignature } from '@/components/paper';
import { Fact, Facts } from '@/components/section';
import { SheetLayout } from '@/components/sheet-layout';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { doctorName, formatDateTime, localDateOf } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { activeBranches, type Branch } from '@/lib/branches';
import { dentalEntryLine } from '@/lib/dental';
import { diagnosisText, NOTE_FIELDS, vitalRows, type EncounterSheet } from '@/lib/encounters';
import { getMe } from '@/lib/session';
import { formSections } from '@/lib/specialty-form';

type Problem = 'FORBIDDEN' | 'NOT_SIGNED' | 'BRANCH_REQUIRED';

/** Memoizado: el título y la página hacen una sola consulta (y un registro en la bitácora). */
const loadSheet = cache(async (id: string, branchId: string): Promise<EncounterSheet | Problem> => {
  const me = await getMe();
  if (!hasRole(me.user.role, ENCOUNTER_WRITE_ROLES)) return 'FORBIDDEN';
  try {
    return await apiFetch<EncounterSheet>(`/encounters/${encodeURIComponent(id)}/sheet${branchId && `?${new URLSearchParams({ branchId })}`}`);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 404 || error.status === 400) notFound();
    if (error.status === 403) return 'FORBIDDEN';
    const code = (error.body as { code?: string } | undefined)?.code;
    if (code === 'NOT_SIGNED' || code === 'BRANCH_REQUIRED') return code;
    throw error;
  }
});

type SheetProps = PageProps<'/consultas/[id]/imprimir'>;
async function sheetOf(props: SheetProps) {
  const [{ id }, { sucursal }] = await Promise.all([props.params, props.searchParams]);
  return { id, sheet: await loadSheet(id, typeof sucursal === 'string' ? sucursal : '') };
}

/** El título es el nombre de archivo que propone el navegador al guardar como PDF; sin datos del paciente. */
export async function generateMetadata(props: SheetProps): Promise<Metadata> {
  const [{ sheet }, me] = await Promise.all([sheetOf(props), getMe()]);
  return { title: typeof sheet === 'string' ? 'MedicalOS' : `Consulta ${localDateOf(sheet.date, me.tenant.timezone)}` };
}

/** Nota de una consulta firmada, para entregarla al paciente o guardarla en papel. */
export default async function EncounterSheetPage(props: SheetProps) {
  const [{ id, sheet }, me] = await Promise.all([sheetOf(props), getMe()]);
  if (sheet === 'BRANCH_REQUIRED') {
    const branches = activeBranches(await apiFetch<Branch[]>('/branches'));
    return (
      <div className="mx-auto flex max-w-170 flex-col items-start gap-4">
        <Button asChild variant="ghost" size="sm" className="-ml-2.5"><Link href={`/consultas/${id}`}><ChevronLeftIcon />Consulta</Link></Button>
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">¿Con qué domicilio se imprime?</h1>
          <p className="mt-0.5 text-muted-foreground">Esta consulta se abrió sin cita y no tiene sucursal.</p>
        </div>
        <nav aria-label="Sucursales" className="flex flex-wrap gap-2">
          {branches.map((branch) => (
            <Button key={branch.id} asChild variant="outline"><Link href={`/consultas/${id}/imprimir?${new URLSearchParams({ sucursal: branch.id })}`}>{branch.name}</Link></Button>
          ))}
        </nav>
      </div>
    );
  }
  if (typeof sheet === 'string') {
    return (
      <Alert variant="destructive">
        <AlertDescription>{sheet === 'NOT_SIGNED' ? 'Solo se imprime una consulta firmada.' : 'No tienes permiso para ver esta consulta.'}</AlertDescription>
      </Alert>
    );
  }

  const timeZone = me.tenant.timezone;
  const { letterhead, note, form, vitalSigns, addenda, dentalChart, specialty, signedAt } = sheet;
  const teeth = (own: boolean) => dentalChart?.entries.filter((entry) => (entry.encounterId === sheet.id) === own).map(dentalEntryLine).join('\n');

  const paper = (
    <Paper letterhead={letterhead} title="Nota de consulta" reference={specialty.name} date={sheet.date} timeZone={timeZone}
      footer={<PaperSignature provider={letterhead.provider} note={signedAt ? `Nota cerrada en el sistema el ${formatDateTime(signedAt, timeZone)}.` : undefined} />}>
      {vitalSigns.length > 0 && (
        <PaperSection title="Signos vitales">
          {vitalSigns.map((vitals) => (
            <p key={vitals.id} className="tabular-nums">
              {vitalRows(vitals).map((row) => row.join(': ')).join(' · ')} <span className="text-muted-foreground">({formatDateTime(vitals.measuredAt, timeZone)})</span>
            </p>
          ))}
        </PaperSection>
      )}
      {NOTE_FIELDS.slice(0, 3).map(({ name, label }) => <PaperSection key={name} title={label} text={note?.[name]} />)}
      {form && formSections(form).map(({ title, rows }, index) => (
        <PaperSection key={index} title={title}>
          <dl>
            {rows.map(([label, text], i) => (
              <div key={i} className="wrap-anywhere whitespace-pre-line"><dt className="inline text-muted-foreground">{label}: </dt><dd className="inline">{text}</dd></div>
            ))}
          </dl>
        </PaperSection>
      ))}
      <PaperSection title="Odontograma: registrado en esta consulta" text={teeth(true)} />
      <PaperSection title="Odontograma: registrado antes" text={teeth(false)} />
      <PaperSection title="Odontograma: dejó de aplicar" text={dentalChart?.closed.map(dentalEntryLine).join('\n')} />
      <PaperSection title="Diagnósticos" text={note?.diagnoses.map((item) => `${diagnosisText(item)}${item.isPrimary && note.diagnoses.length > 1 ? ' (principal)' : ''}`).join('\n')} />
      {NOTE_FIELDS.slice(3).map(({ name, label }) => <PaperSection key={name} title={label} text={note?.[name]} />)}
      {addenda.map((addendum) => (
        <PaperSection key={addendum.id} title={`Adenda: ${addendum.reason}`} text={addendum.content}>
          <p className="text-muted-foreground">{doctorName(addendum.author)}, {formatDateTime(addendum.createdAt, timeZone)}</p>
        </PaperSection>
      ))}
    </Paper>
  );

  return (
    <SheetLayout
      back={{ href: `/consultas/${id}`, label: 'Consulta' }} title="Nota de consulta" reference={specialty.name}
      facts={
        <Facts>
          <Fact label="Paciente"><Link href={`/pacientes/${sheet.patient.id}`} prefetch={false} className="underline-offset-4 hover:underline">{sheet.patient.firstName} {sheet.patient.lastName}</Link></Fact>
          <Fact label="Médico">{doctorName(letterhead.provider)}</Fact>
          <Fact label="Fecha">{formatDateTime(sheet.date, timeZone)}</Fact>
          <Fact label="Sucursal">{letterhead.branch.name}</Fact>
        </Facts>
      }
      paper={paper} />
  );
}
