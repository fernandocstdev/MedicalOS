import { ClerkProvider } from '@clerk/nextjs';
import type { Metadata } from 'next';
import { Manrope } from 'next/font/google';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import './globals.css';

const manrope = Manrope({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: 'MedicalOS',
  description: 'Gestión integral para consultorios y clínicas',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <html lang="es-MX" className={cn('font-sans antialiased', manrope.variable)}>
        <body className="min-h-svh">{children}</body>
      </html>
    </ClerkProvider>
  );
}
