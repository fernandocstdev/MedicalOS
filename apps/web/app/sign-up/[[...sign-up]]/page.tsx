import { SignUp } from '@clerk/nextjs';
import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth-shell';
import { authAppearance } from '@/lib/clerk-theme';

export const metadata: Metadata = { title: 'Crea tu cuenta · MedicalOS' };

export default function SignUpPage() {
  return <AuthShell><SignUp appearance={authAppearance} /></AuthShell>;
}
