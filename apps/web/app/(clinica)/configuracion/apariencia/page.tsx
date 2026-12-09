import { cookies } from 'next/headers';
import { PageHeader } from '@/components/page-header';
import { parseTheme, THEME_COOKIE } from '@/lib/theme';
import { ThemePicker } from './theme-picker';

/** Preferencias personales de la interfaz; se guardan en este navegador. */
export default async function AppearancePage() {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <>
      <PageHeader title="Apariencia" description="Cómo se ve MedicalOS en este navegador. No cambia nada para el resto del equipo." />
      <ThemePicker initial={theme} />
    </>
  );
}
