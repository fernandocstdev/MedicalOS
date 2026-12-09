/** Respuestas de `/account/*` (ver apps/api/src/account/account.service.ts). */
export interface AccountClinic {
  name: string;
  slug: string;
  url:  string;
}

export interface CreatedClinic extends AccountClinic {
  organizationId: string;
}

export interface SignupConfig {
  accessCodeRequired: boolean;
  trialDays:          number;
}

export interface SlugAvailability {
  slug:      string;
  available: boolean;
  reason?:   'RESERVED' | 'TAKEN';
}
