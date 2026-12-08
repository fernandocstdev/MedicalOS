import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { hasRole, PATIENT_DELETE_ROLES } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ageFrom, formatDate, formatPhone, SEX_LABELS } from '@/lib/patients';
import { getMe } from '@/lib/session';
import { DeletePatientButton } from './delete-button';
import { loadPatient } from './load';

export default async function PatientPage(props: PageProps<'/pacientes/[id]'>) {
  const { id } = await props.params;
  const [patient, me] = await Promise.all([loadPatient(id), getMe()]);

  const details = [
    ['Fecha de nacimiento', formatDate(patient.dateOfBirth)],
    ['Teléfono', formatPhone(patient.phone)],
    ['Correo', patient.email ?? '—'],
    ['CURP', patient.curp ?? '—'],
    ['Aviso de privacidad', patient.consentGivenAt ? `Aceptado el ${formatDate(patient.consentGivenAt)}` : 'Sin registro'],
    ['Registrado', formatDate(patient.createdAt)],
  ] as const;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/pacientes"><ArrowLeftIcon /> Pacientes</Link>
      </Button>
      <PageHeader
        title={`${patient.firstName} ${patient.lastName}`}
        description={`${ageFrom(patient.dateOfBirth)} años · ${SEX_LABELS[patient.sex]}`}
        actions={
          <>
            <Button asChild variant="outline"><Link href={`/pacientes/${patient.id}/editar`}>Editar</Link></Button>
            {hasRole(me.user.role, PATIENT_DELETE_ROLES) && <DeletePatientButton id={patient.id} />}
          </>
        }
      />

      <Card>
        <CardHeader><CardTitle>Datos generales</CardTitle></CardHeader>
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
    </>
  );
}
