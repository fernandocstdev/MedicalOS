import { DEFAULT_CONSENT_AUTHORIZATION } from '@medicalos/types';
import { SettingsHeader } from '../../../settings-parts';
import { ConsentForm } from '../consent-form';

export default function NewConsentPage() {
  return (
    <>
      <SettingsHeader back={{ href: '/configuracion/consentimientos', label: 'Consentimientos' }} title="Agregar consentimiento" />
      <ConsentForm id={null} initial={{ title: '', procedure: '', risks: '', benefits: '', alternatives: '', authorization: DEFAULT_CONSENT_AUTHORIZATION }} />
    </>
  );
}
