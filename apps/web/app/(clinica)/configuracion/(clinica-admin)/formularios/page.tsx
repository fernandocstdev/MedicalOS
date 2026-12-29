import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { doctorName } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { fieldsText, FORM_STATUS_LABELS, type ClinicFormSummary } from '@/lib/clinic-forms';

/** Qué campos aparecen en la consulta de cada especialidad. */
export default async function FormsPage() {
  const forms = await apiFetch<ClinicFormSummary[]>('/forms');
  const names = ({ providers }: ClinicFormSummary) => providers.map(doctorName).join(', ') || 'Ningún médico';

  return (
    <>
      <PageHeader
        title="Formularios"
        description={<>Los campos que se llenan en la consulta, además de la nota. Dependen de la especialidad de cada médico, que se elige en <Link href="/agenda/medicos" className="link">Médicos</Link>.</>}
      />
      <Card className="py-0 [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Especialidad</TableHead>
              <TableHead>Formulario</TableHead>
              <TableHead className="hidden md:table-cell">Médicos</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {forms.map((form) => (
              <TableRow key={form.id}>
                <TableCell className="whitespace-normal wrap-anywhere">
                  <Link href={`/configuracion/formularios/${form.id}`} className="font-medium hover:underline">{form.name}</Link>
                  <div className="text-xs text-muted-foreground md:hidden">{names(form)}</div>
                </TableCell>
                <TableCell className="whitespace-normal">
                  {FORM_STATUS_LABELS[form.status]}
                  {(form.status === 'BASE' || form.status === 'CUSTOM') && <span className="text-muted-foreground tabular-nums"> · {fieldsText(form.fieldCount)}</span>}
                </TableCell>
                <TableCell className="hidden max-w-xs truncate text-muted-foreground md:table-cell">{names(form)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
