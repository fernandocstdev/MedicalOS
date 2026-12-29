import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CLINIC_SETTINGS_ROLES, hasRole, PATIENT_RECORD_ROLES } from '@medicalos/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getPrivacyNotice } from '@/lib/privacy-notice';
import { getMe } from '@/lib/session';
import { createPatient } from '../actions';
import { PatientForm } from '../patient-form';

export default async function NewPatientPage() {
  const [me, notice] = await Promise.all([getMe(), getPrivacyNotice()]);
  if (!hasRole(me.user.role, PATIENT_RECORD_ROLES)) redirect('/pacientes');
  const notified = !notice.complete && (
    <Alert variant="destructive">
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
  );
  return <PatientForm title="Registrar paciente" notice={notified} action={createPatient} cancelHref="/pacientes" />;
}
