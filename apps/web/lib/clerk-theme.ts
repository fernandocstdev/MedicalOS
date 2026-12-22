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

// Una línea en vez de recuadro; Clerk dibuja los bordes con sombras y aquí son bordes
const LINE_INPUT = 'h-11 rounded-none border-0 border-b border-muted-foreground/40 bg-transparent px-0 text-base shadow-none transition-colors duration-150 hover:border-foreground focus:border-primary focus:shadow-[0_1px_0_0_var(--primary)] aria-invalid:border-destructive';
// Arriba a la derecha del panel de `AuthShell`: por eso nada entre el panel y este enlace lleva `position`
const PANEL_CORNER = 'absolute top-7 right-5 m-0 p-0 sm:right-10 lg:top-9 lg:right-12';

/**
 * Para las pantallas de acceso: sin tarjeta, directo en el panel de `AuthShell`, con el botón redondo desde tablet y
 * el pie de Clerk hasta abajo. Vale para todos los pasos (contraseña, código, recuperación).
 */
export const authAppearance: ProviderProps['appearance'] = {
  elements: {
    rootBox:           'mx-auto flex w-full max-w-2xl flex-1 flex-col',
    cardBox:           'static flex w-full max-w-full flex-1 flex-col overflow-visible rounded-none border-0 bg-transparent shadow-none',
    card:              'static justify-start gap-8 overflow-visible rounded-none border-0 bg-transparent p-0 pt-14 text-left shadow-none lg:pt-[max(3.5rem,calc(50vh-22rem))]',
    header:            'items-start gap-2 text-left',
    headerTitle:       'text-left text-4xl leading-tight font-medium tracking-[-0.04em] text-balance sm:text-5xl',
    headerSubtitle:    'text-left',
    formFieldInput:    LINE_INPUT,
    formButtonPrimary: 'h-11 border-0 bg-primary text-sm font-medium text-primary-foreground shadow-none transition-colors duration-150 hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 after:hidden sm:ml-auto sm:size-24 sm:rounded-full sm:p-0',
    buttonArrowIcon:   'hidden',
    socialButtonsBlockButton: 'h-11 rounded-lg border border-input shadow-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
    footer:            'static m-0 mt-auto bg-transparent bg-none p-0',
    footerAction__signIn: PANEL_CORNER,
    footerAction__signUp: PANEL_CORNER,
    footerItem:        'border-0 px-0 pt-8 pb-0 *:items-start [&>*>*]:justify-start',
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
