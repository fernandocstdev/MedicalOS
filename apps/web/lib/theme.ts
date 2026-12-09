/**
 * Tema de color elegido por cada persona en Configuración > Apariencia. Se guarda en este navegador
 * (cookie `theme`) para que el servidor pinte el tema correcto desde la primera carga, sin parpadeo.
 * "system" (sin cookie) sigue la preferencia del sistema operativo; ver el variante `dark` en globals.css.
 */
export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE = 'theme';

export function parseTheme(value: string | undefined): Theme {
  return value === 'light' || value === 'dark' ? value : 'system';
}

/** Clase de <html> que fuerza el tema; con "system" no lleva ninguna. */
export const themeClass = (theme: Theme) => (theme === 'system' ? undefined : theme);
