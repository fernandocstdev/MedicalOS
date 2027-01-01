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
    fontSize:               '0.8125rem',
    borderRadius:           '0.5rem',
  },
};

// El campo de la app (components/ui/input.tsx). Clerk dibuja los bordes con sombras y aquí son bordes
const INPUT = 'h-9 rounded-lg border border-input bg-card px-3 text-[16px] shadow-none transition-colors pointer-coarse:h-11 md:text-sm hover:border-input focus:border-ring focus:shadow-[0_0_0_1px_var(--ring)] aria-invalid:border-destructive';
const BUTTON = 'h-9 rounded-full text-sm font-medium shadow-none transition-colors duration-150 pointer-coarse:h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid';
const TEXT_LINK = 'font-medium text-foreground hover:text-foreground hover:underline';

const elements = {
  rootBox:           'flex w-full flex-1 flex-col',
  cardBox:           'static flex w-full max-w-full flex-1 flex-col overflow-visible rounded-none border-0 bg-transparent shadow-none',
  card:              'static justify-start gap-5 overflow-visible rounded-none border-0 bg-transparent p-0 text-left shadow-none',
  header:            'items-start gap-1 text-left',
  headerTitle:       'text-left text-2xl font-semibold tracking-[-0.02em] text-balance',
  headerSubtitle:    'text-left text-sm text-muted-foreground',
  main:              'gap-5',
  form:              'gap-5',
  formFieldLabel:    'text-xs font-normal text-foreground/75',
  formFieldInput:    INPUT,
  formFieldAction:   TEXT_LINK,
  formResendCodeLink: TEXT_LINK,
  alternativeMethodsBlockButton: `${BUTTON} border border-input hover:bg-muted`,
  formButtonPrimary: `${BUTTON} border-0 bg-primary text-primary-foreground hover:bg-primary/80 after:hidden`,
  buttonArrowIcon:   'hidden',
  socialButtonsBlockButton: `${BUTTON} border border-input hover:bg-muted`,
  dividerText:       'text-xs text-muted-foreground',
  // Debajo del formulario, cambiar entre entrar y crear cuenta; el aviso de Clerk, hasta abajo
  footer:            'static m-0 mt-5 flex flex-1 flex-col items-start bg-transparent bg-none p-0',
  footerAction:      'm-0 justify-start p-0',
  footerActionText:  'text-sm text-muted-foreground',
  footerActionLink:  `text-sm ${TEXT_LINK}`,
  footerItem:        'mt-auto border-0 px-0 pt-8 pb-0 *:items-start [&>*>*]:justify-start',
};

/**
 * Para las pantallas de acceso: sin tarjeta, directo en el panel de `AuthShell`, con los campos y botones de la app.
 * Vale para todos los pasos (contraseña, código, recuperación).
 */
export const authAppearance: ProviderProps['appearance'] = { elements };

/** La invitación lleva su propio título. */
export const invitationAppearance: ProviderProps['appearance'] = { elements: { ...elements, header: 'hidden' } };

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
