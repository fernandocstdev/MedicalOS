import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { RowLink } from '@/components/row-link';
import { Button } from '@/components/ui/button';
import { TableCell, TableRow } from '@/components/ui/table';
import { apiFetch } from '@/lib/api-client';
import type { ConsentTemplate } from '@/lib/documents';
import { SettingsHeader, SettingsTable } from '../../settings-parts';

/** Textos de consentimiento informado que se emiten desde la consulta. */
export default async function ConsentsPage() {
  const templates = await apiFetch<ConsentTemplate[]>('/consent-templates');
  return (
    <>
      <SettingsHeader
        title="Consentimientos"
        description="Los textos que el médico elige en la consulta, ajusta para el paciente e imprime para firma. Los ya emitidos no cambian."
        actions={<Button asChild><Link href="/configuracion/consentimientos/nuevo"><PlusIcon /> Agregar consentimiento</Link></Button>}
      />
      {templates.length === 0 ? (
        <p className="text-muted-foreground">Aún no hay consentimientos. Crea el primero, por ejemplo “Extracción dental” o “Cirugía menor”.</p>
      ) : (
        <SettingsTable columns={[{ label: 'Título', className: 'w-2/5' }, { label: 'Procedimiento', className: 'max-sm:hidden' }]}>
          {templates.map(({ id, title, procedure }) => (
            <TableRow key={id}>
              <TableCell className="relative"><RowLink href={`/configuracion/consentimientos/${id}`}>{title}</RowLink></TableCell>
              <TableCell className="max-sm:hidden"><span className="line-clamp-1 text-muted-foreground">{procedure}</span></TableCell>
            </TableRow>
          ))}
        </SettingsTable>
      )}
    </>
  );
}
