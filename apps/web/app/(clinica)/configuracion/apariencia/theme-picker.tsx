'use client';

import { MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { THEME_COOKIE, themeClass, THEMES, type Theme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const OPTIONS: Record<Theme, { label: string; hint: string; icon: LucideIcon }> = {
  system: { label: 'Sistema', hint: 'Igual que tu computadora o teléfono', icon: MonitorIcon },
  light:  { label: 'Claro',   hint: 'Fondo claro siempre',                 icon: SunIcon },
  dark:   { label: 'Oscuro',  hint: 'Fondo oscuro siempre',                icon: MoonIcon },
};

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
    <Card>
      <CardHeader>
        <CardTitle>Tema</CardTitle>
        <CardDescription>Modo claro u oscuro.</CardDescription>
      </CardHeader>
      <CardContent>
        <div role="radiogroup" aria-label="Tema" className="grid gap-3 sm:grid-cols-3">
          {THEMES.map((option) => {
            const { label, hint, icon: Icon } = OPTIONS[option];
            const selected = option === theme;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => choose(option)}
                className={cn(
                  'flex items-start gap-3 rounded-lg border p-4 text-left transition-colors outline-none',
                  'hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
                  selected ? 'border-primary bg-accent text-accent-foreground hover:bg-accent' : 'border-border',
                )}
              >
                <Icon aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{label}</span>
                  <span className={cn('text-xs', selected ? 'text-accent-foreground/80' : 'text-muted-foreground')}>{hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
