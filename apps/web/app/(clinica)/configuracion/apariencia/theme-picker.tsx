'use client';

import { useState } from 'react';
import { THEME_COOKIE, themeClass, THEMES, type Theme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const LABELS: Record<Theme, string> = { system: 'Sistema', light: 'Claro', dark: 'Oscuro' };

/** Cambia el tema al momento (clase de <html>) y lo guarda en la cookie para las siguientes cargas. */
function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  const forced = themeClass(theme);
  if (forced) root.classList.add(forced);
  document.cookie = forced
    ? `${THEME_COOKIE}=${forced}; path=/; max-age=31536000; samesite=lax`
    : `${THEME_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

export function ThemePicker({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState(initial);

  const choose = (next: Theme) => {
    setTheme(next);
    applyTheme(next);
  };

  return (
    <fieldset className="grid grid-cols-3 gap-3 sm:gap-3.5">
      <legend className="sr-only">Tema</legend>
      {THEMES.map((option) => (
        <label key={option} className="group flex cursor-pointer flex-col gap-2">
          <input type="radio" name="theme" value={option} checked={option === theme} onChange={() => choose(option)} className="sr-only" />
          <span aria-hidden className="flex h-24 overflow-hidden rounded-xl border ring-offset-panel group-hover:border-input group-has-checked:ring-2 group-has-checked:ring-primary group-has-focus-visible:ring-2 group-has-focus-visible:ring-ring group-has-focus-visible:ring-offset-2">
            {option !== 'dark' && <Sample dark={false} />}
            {option !== 'light' && <Sample dark />}
          </span>
          <span className="font-medium">{LABELS[option]}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Miniatura de la app. Sus colores son fijos: muestra un tema aunque se esté usando el otro. */
function Sample({ dark }: { dark: boolean }) {
  return (
    <span className={cn('flex min-w-0 flex-1 p-2', dark ? 'bg-[#0A0A0B]' : 'bg-[#F0F0F2]')}>
      <span className={cn('flex flex-1 flex-col gap-1.5 rounded-md p-2.5', dark ? 'bg-[#1C1C1F]' : 'bg-white shadow-xs')}>
        <span className={cn('h-1.5 w-1/2 rounded-full', dark ? 'bg-[#F2F2F3]' : 'bg-[#0A0A0A]')} />
        <span className={cn('h-1.5 w-full rounded-full', dark ? 'bg-[#3A3A3F]' : 'bg-[#E3E3E6]')} />
        <span className={cn('h-1.5 w-3/4 rounded-full', dark ? 'bg-[#3A3A3F]' : 'bg-[#E3E3E6]')} />
      </span>
    </span>
  );
}
