import { OrganizationList } from '@clerk/nextjs';
import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth-shell';
import { authAppearance } from '@/lib/clerk-theme';

export const metadata: Metadata = { title: 'Elige una clínica · MedicalOS' };

/** Cada clínica es una organización de Clerk; la API exige una organización activa. */
export default function SelectClinicPage() {
  return (
    <AuthShell size="list">
      <OrganizationList hidePersonal appearance={authAppearance} afterSelectOrganizationUrl="/" afterCreateOrganizationUrl="/" />
    </AuthShell>
  );
}
