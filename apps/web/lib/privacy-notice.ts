import 'server-only';
import { apiFetchPublic } from './api-client';

export interface PrivacyNotice {
  clinicName:     string;
  legalName:      string | null;
  privacyAddress: string | null;
  privacyEmail:   string | null;
  privacyPhone:   string | null;
  updatedAt:      string | null;
  /** Razón social, domicilio y correo capturados: el aviso se puede publicar */
  complete:       boolean;
}

export const PRIVACY_NOTICE_PATH = '/aviso-de-privacidad';

/** Datos del responsable para el aviso de la clínica del request (endpoint público). */
export function getPrivacyNotice(): Promise<PrivacyNotice> {
  return apiFetchPublic<PrivacyNotice>('/clinic/privacy-notice');
}
