'use client';

import { MoonIcon, SunIcon } from 'lucide-react';
import { THEME_COOKIE, themeClass, type Theme } from '@/lib/theme';

/** Cambia el tema al momento (clase de <html>) y lo guarda en la cookie para las siguientes cargas. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  const forced = themeClass(theme);
  if (forced) root.classList.add(forced);
  document.cookie = forced
    ? `${THEME_COOKIE}=${forced}; path=/; max-age=31536000; samesite=lax`
    : `${THEME_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

/** Alterna entre claro y oscuro desde el encabezado; "Sistema" se elige en Configuración > Apariencia. */
export function ThemeToggle({ className }: { className?: string }) {
  const toggle = () => {
    const { classList } = document.documentElement;
    const isDark = classList.contains('dark') || (!classList.contains('light') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    applyTheme(isDark ? 'light' : 'dark');
  };
  return (
    <button type="button" onClick={toggle} aria-label="Cambiar entre claro y oscuro" title="Cambiar entre claro y oscuro" className={className}>
      <MoonIcon aria-hidden className="size-4 dark:hidden" strokeWidth={1.75} />
      <SunIcon aria-hidden className="hidden size-4 dark:block" strokeWidth={1.75} />
    </button>
  );
}
