import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CLINIC_SETTINGS_ROLES, hasRole, PATIENT_RECORD_ROLES } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getPrivacyNotice } from '@/lib/privacy-notice';
import { getMe } from '@/lib/session';
import { createPatient } from '../actions';
import { PatientForm } from '../patient-form';

export default async function NewPatientPage() {
  const [me, notice] = await Promise.all([getMe(), getPrivacyNotice()]);
  if (!hasRole(me.user.role, PATIENT_RECORD_ROLES)) redirect('/pacientes');
  return (
    <>
      <PageHeader title="Registrar paciente" />
      {!notice.complete && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>
            {hasRole(me.user.role, CLINIC_SETTINGS_ROLES) ? (
              <p>
                La clínica aún no publica su aviso de privacidad, así que el paciente no puede consultarlo.{' '}
                <Link href="/configuracion/aviso-de-privacidad" className="underline">Complétalo aquí</Link>.
              </p>
            ) : (
              <p>La clínica aún no publica su aviso de privacidad. Pide a un administrador que lo complete.</p>
            )}
          </AlertDescription>
        </Alert>
      )}
      <PatientForm action={createPatient} cancelHref="/pacientes" />
    </>
  );
}
