import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { PRIVACY_NOTICE_PATH, getPrivacyNotice } from '@/lib/privacy-notice';
import { getMe } from '@/lib/session';
import { PrivacyForm } from './privacy-form';

/** Datos del responsable con los que se publica el aviso de privacidad. Solo administradores. */
export default async function PrivacySettingsPage() {
  const [me, notice] = await Promise.all([getMe(), getPrivacyNotice()]);
  if (!hasRole(me.user.role, CLINIC_SETTINGS_ROLES)) redirect('/');

  return (
    <>
      <PageHeader
        title="Aviso de privacidad"
        description="Tu clínica es la responsable de los datos de sus pacientes. Con estos datos se publica su aviso."
      />

      <Alert className="mb-4">
        <AlertTitle>{notice.complete ? 'Aviso publicado' : 'Aviso sin publicar'}</AlertTitle>
        <AlertDescription>
          {notice.complete ? (
            <p>
              Tus pacientes pueden consultarlo en{' '}
              <Link href={PRIVACY_NOTICE_PATH} target="_blank" className="text-primary underline">{PRIVACY_NOTICE_PATH}</Link>.
            </p>
          ) : (
            <p>Completa razón social, domicilio y correo para publicarlo antes de registrar pacientes reales.</p>
          )}
          <p>
            El texto se arma con una plantilla base conforme a la LFPDPPP y la NOM-004. Revísalo con tu asesor legal
            antes de usarlo.
          </p>
        </AlertDescription>
      </Alert>

      <PrivacyForm
        initial={{
          legalName:      notice.legalName ?? '',
          privacyAddress: notice.privacyAddress ?? '',
          privacyEmail:   notice.privacyEmail ?? '',
          privacyPhone:   notice.privacyPhone ?? '',
        }}
      />
    </>
  );
}
