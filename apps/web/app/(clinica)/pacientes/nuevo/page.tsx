import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getPrivacyNotice } from '@/lib/privacy-notice';
import { getMe } from '@/lib/session';
import { createPatient } from '../actions';
import { PatientForm } from '../patient-form';

export default async function NewPatientPage() {
  const [notice, me] = await Promise.all([getPrivacyNotice(), getMe()]);
  return (
    <>
      <PageHeader title="Registrar paciente" />
      {!notice.complete && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>
            {me.user.role === 'CLINIC_ADMIN' ? (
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
