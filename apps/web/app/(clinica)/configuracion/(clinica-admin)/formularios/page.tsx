import Link from 'next/link';
import { RowLink } from '@/components/row-link';
import { TableCell, TableRow } from '@/components/ui/table';
import { apiFetch } from '@/lib/api-client';
import { fieldsText, FORM_STATUS_LABELS, type ClinicFormSummary } from '@/lib/clinic-forms';
import { SettingsHeader, SettingsTable } from '../../settings-parts';

/** Qué campos aparecen en la consulta de cada especialidad. */
export default async function FormsPage() {
  const forms = await apiFetch<ClinicFormSummary[]>('/forms');

  return (
    <>
      <SettingsHeader title="Formularios" description="Los campos que se llenan en la consulta, según la especialidad." />
      <SettingsTable columns={[{ label: 'Especialidad', className: 'w-2/5' }, { label: 'Formulario' }, { label: 'Médicos' }]}>
        {forms.map(({ id, name, status, fieldCount, providers }) => (
          <TableRow key={id}>
            <TableCell className="relative"><RowLink href={`/configuracion/formularios/${id}`}>{name}</RowLink></TableCell>
            <TableCell>
              {FORM_STATUS_LABELS[status]}
              {(status === 'BASE' || status === 'CUSTOM') && <span className="text-muted-foreground tabular-nums"> · {fieldsText(fieldCount)}</span>}
            </TableCell>
            <TableCell className="tabular-nums">{providers.length}</TableCell>
          </TableRow>
        ))}
      </SettingsTable>
      <p className="text-muted-foreground">La especialidad de cada médico se elige en <Link href="/agenda/medicos" className="link">Médicos</Link>.</p>
    </>
  );
}
