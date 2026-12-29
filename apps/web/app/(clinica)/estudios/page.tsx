import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ENCOUNTER_WRITE_ROLES, hasRole } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { localDateOf } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { formatFolio, type PendingStudyOrder } from '@/lib/documents';
import { formatDate } from '@/lib/patients';
import { getMe } from '@/lib/session';

/** Órdenes de estudios propias que aún esperan algún resultado. */
export default async function PendingStudiesPage() {
  const { user, tenant } = await getMe();
  if (!hasRole(user.role, ENCOUNTER_WRITE_ROLES)) redirect('/');
  const orders = await apiFetch<PendingStudyOrder[]>('/study-orders/pending');

  return (
    <>
      <PageHeader title="Estudios pendientes" description="Lo que pediste y aún no tiene resultado, lo más antiguo primero." />
      <Card className="py-0">
        {orders.length === 0 ? <p className="px-4 py-12 text-center text-muted-foreground">No esperas ningún resultado.</p> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Paciente</TableHead>
                <TableHead>Faltan</TableHead>
                <TableHead className="hidden sm:table-cell">Pedidos el</TableHead>
                <TableHead className="hidden pr-4 sm:table-cell">Folio</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map(({ id, folio, issuedAt, patient, missing }) => {
                const issuedOn = formatDate(localDateOf(issuedAt, tenant.timezone));
                return (
                  <TableRow key={id}>
                    <TableCell className="pl-4 whitespace-normal wrap-anywhere">
                      <Link href={`/documentos/${id}`} className="font-medium text-primary hover:underline">{patient.firstName} {patient.lastName}</Link>
                      <span className="block text-xs text-muted-foreground tabular-nums sm:hidden">{issuedOn}</span>
                    </TableCell>
                    <TableCell className="whitespace-normal wrap-anywhere">{missing.join(', ')}</TableCell>
                    <TableCell className="hidden tabular-nums sm:table-cell">{issuedOn}</TableCell>
                    <TableCell className="hidden pr-4 tabular-nums sm:table-cell">{formatFolio(folio)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
