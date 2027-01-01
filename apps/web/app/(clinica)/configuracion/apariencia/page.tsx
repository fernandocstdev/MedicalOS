import { cookies } from 'next/headers';
import { parseTheme, THEME_COOKIE } from '@/lib/theme';
import { SettingsHeader } from '../settings-parts';
import { ThemePicker } from './theme-picker';

/** Preferencias personales de la interfaz; se guardan en este navegador. */
export default async function AppearancePage() {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <>
      <SettingsHeader title="Apariencia" description="Solo cambia en este navegador, no para el resto del equipo." />
      <ThemePicker initial={theme} />
    </>
  );
}
