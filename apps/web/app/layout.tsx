import { ClerkProvider } from '@clerk/nextjs';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { clerkAppearance, clerkLocalization } from '@/lib/clerk-theme';
import { parseTheme, THEME_COOKIE, themeClass } from '@/lib/theme';
import { cn } from '@/lib/utils';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: 'MedicalOS',
  description: 'Gestión integral para consultorios y clínicas',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up" appearance={clerkAppearance} localization={clerkLocalization}>
      <html lang="es-MX" className={cn('font-sans antialiased', inter.variable, themeClass(theme))}>
        <body className="min-h-svh">{children}</body>
      </html>
    </ClerkProvider>
  );
}
