import { CircleCheckIcon, CircleDashedIcon } from 'lucide-react';
import { StatusChip } from '@/components/status-chip';
import { PRIVACY_NOTICE_PATH, getPrivacyNotice } from '@/lib/privacy-notice';
import { SettingsHeader } from '../../settings-parts';
import { PrivacyForm } from './privacy-form';

/** Datos del responsable con los que se publica el aviso de privacidad. */
export default async function PrivacySettingsPage() {
  const notice = await getPrivacyNotice();

  return (
    <>
      <SettingsHeader
        title="Aviso de privacidad"
        description="Tu clínica es la responsable de los datos de sus pacientes. Con estos datos se publica su aviso."
        actions={notice.complete
          ? <StatusChip icon={CircleCheckIcon} tone="success">Publicado</StatusChip>
          : <StatusChip icon={CircleDashedIcon} tone="warning">Sin publicar</StatusChip>}
      />
      <PrivacyForm
        noticeHref={notice.complete ? PRIVACY_NOTICE_PATH : undefined}
        initial={{
          legalName:      notice.legalName ?? '',
          privacyAddress: notice.privacyAddress ?? '',
          privacyEmail:   notice.privacyEmail ?? '',
          privacyPhone:   notice.privacyPhone ?? '',
        }}
      />
      <p className="text-muted-foreground">
        El texto se arma con una plantilla base conforme a la LFPDPPP y la NOM-004. Revísalo con tu asesor legal
        antes de usarlo{notice.complete ? '' : ' y publícalo antes de registrar pacientes reales'}.
      </p>
    </>
  );
}
