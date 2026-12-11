import type { ClerkProvider } from '@clerk/nextjs';
import { esMX } from '@clerk/localizations/es-MX';
import type { ComponentProps } from 'react';

type ProviderProps = ComponentProps<typeof ClerkProvider>;

/** Los componentes de Clerk con los tokens de globals.css: siguen solos el modo claro u oscuro. */
export const clerkAppearance: ProviderProps['appearance'] = {
  // En una capa de CSS, para que las clases de Tailwind de `elements` ganen
  cssLayerName: 'clerk',
  options: { logoPlacement: 'none', socialButtonsVariant: 'blockButton' },
  variables: {
    colorPrimary:           'var(--primary)',
    colorPrimaryForeground: 'var(--primary-foreground)',
    colorBackground:        'var(--card)',
    colorForeground:        'var(--foreground)',
    colorMuted:             'var(--muted)',
    colorMutedForeground:   'var(--muted-foreground)',
    colorNeutral:           'var(--foreground)',
    colorInput:             'var(--card)',
    colorInputForeground:   'var(--foreground)',
    colorBorder:            'var(--foreground)',
    colorDanger:            'var(--destructive)',
    colorSuccess:           'var(--success)',
    colorWarning:           'var(--warning)',
    colorRing:              'var(--ring)',
    fontFamily:             'var(--font-sans)',
    fontSize:               '0.875rem',
    borderRadius:           '0.5rem',
  },
};

/** Para las pantallas de acceso: ocupa el ancho de `AuthShell` y usa la misma tarjeta que el resto, sin sombras. */
export const authAppearance: ProviderProps['appearance'] = {
  elements: {
    rootBox:           'w-full',
    cardBox:           'w-full max-w-full rounded-xl border bg-card shadow-none',
    card:              'rounded-xl border-0 bg-card shadow-none',
    headerTitle:       'text-[22px] font-semibold tracking-tight',
    // Clerk dibuja los bordes con sombras; aquí son bordes, como en `components/ui/input.tsx`
    formFieldInput:    'h-10 border border-input shadow-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive',
    formButtonPrimary: 'h-10 border-0 bg-primary text-sm font-medium text-primary-foreground shadow-none hover:bg-primary/85 after:hidden',
    footer:            'bg-none',
    socialButtonsBlockButton: 'h-10 border border-input shadow-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
  },
};

const APP_NAME = 'MedicalOS';

/** Español de Clerk con el nombre bien escrito, de tú y sin las pantallas que no usamos (todo viaja en cada página). */
function localization(): ProviderProps['localization'] {
  const {
    apiKeys: _apiKeys, organizationProfile: _organizationProfile, billing: _billing, configureSSO: _configureSSO, waitlist: _waitlist, ...used
  } = esMX as typeof esMX & Record<string, unknown>;
  const text = JSON.stringify(used).replaceAll('{{applicationName}}', APP_NAME).replaceAll('a{{identifier}}', 'a {{identifier}}');
  const base = JSON.parse(text) as typeof esMX;
  return {
    ...base,
    formFieldInputPlaceholder__emailAddress_username: 'Correo o nombre de usuario',
    formFieldInputPlaceholder__username: 'Elige un nombre de usuario',
    formFieldInputPlaceholder__signUpPassword: 'Crea una contraseña',
    formFieldAction__forgotPassword: '¿Olvidaste tu contraseña?',
    signIn: {
      ...base.signIn,
      start:     { ...base.signIn?.start, title: 'Inicia sesión', subtitle: 'Entra a tu cuenta de MedicalOS', actionText: '¿No tienes cuenta?', actionLink: 'Crea una' },
      passwordCompromised: { title: 'Contraseña comprometida' },
      passwordUntrusted:   { title: 'Contraseña poco segura' },
      password:  { ...base.signIn?.password, title: 'Escribe tu contraseña', actionLink: 'Usar otro método' },
      emailCode: { ...base.signIn?.emailCode, title: 'Revisa tu correo', resendButton: '¿No te llegó? Reenviar código' },
    },
    signUp: {
      ...base.signUp,
      start:     { ...base.signUp?.start, title: 'Crea tu cuenta', subtitle: 'Para entrar a MedicalOS', actionText: '¿Ya tienes cuenta?', actionLink: 'Inicia sesión' },
      continue:  { ...base.signUp?.continue, title: 'Completa tus datos', subtitle: 'Solo falta esto para continuar', actionText: '¿Ya tienes cuenta?', actionLink: 'Inicia sesión' },
    },
    // Las que Clerk aún no traduce y sí pueden salir aquí
    unstable__errors: {
      ...base.unstable__errors,
      form_new_password_matches_current:  'La contraseña nueva no puede ser igual a la actual.',
      form_password_matches_identifier:   'La contraseña no puede ser igual a tu correo o nombre de usuario.',
      form_password_untrusted__sign_in:   'Tu contraseña podría estar comprometida. Entra con otro método y luego cámbiala.',
      too_many_requests:                  'Demasiados intentos. Espera un momento y vuelve a intentar.',
    },
    organizationList: { ...base.organizationList, titleWithoutPersonal: 'Elige una clínica', subtitle: 'Para continuar con MedicalOS' },
  };
}

export const clerkLocalization = localization();
