import { SignIn } from '@clerk/nextjs';
import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth-shell';
import { authAppearance } from '@/lib/clerk-theme';

export const metadata: Metadata = { title: 'Inicia sesión · MedicalOS' };

export default function SignInPage() {
  return <AuthShell><SignIn appearance={authAppearance} /></AuthShell>;
}
