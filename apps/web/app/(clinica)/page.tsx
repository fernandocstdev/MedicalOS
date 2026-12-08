import Link from 'next/link';
import { AGENDA_ROLES, hasRole, PATIENT_RECORD_ROLES, ROLE_LABELS } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getMe } from '@/lib/session';

export default async function HomePage() {
  const { user } = await getMe();
  return (
    <>
      <PageHeader title={`Hola, ${user.firstName}`} description={ROLE_LABELS[user.role]} />
      <Card>
        <CardHeader>
          <CardTitle>Accesos rápidos</CardTitle>
          <CardDescription>Lo que más se usa en el día.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {hasRole(user.role, AGENDA_ROLES) && (
            <Button asChild variant="outline"><Link href="/agenda">Ver disponibilidad</Link></Button>
          )}
          <Button asChild variant="outline"><Link href="/pacientes">Ver pacientes</Link></Button>
          {hasRole(user.role, PATIENT_RECORD_ROLES) && (
            <Button asChild><Link href="/pacientes/nuevo">Registrar paciente</Link></Button>
          )}
        </CardContent>
      </Card>
    </>
  );
}
