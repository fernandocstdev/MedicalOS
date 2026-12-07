import { ClerkProvider } from '@clerk/nextjs';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'MedicalOS',
  description: 'Gestión integral para consultorios y clínicas',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <html lang="es-MX">
        <body>{children}</body>
      </html>
    </ClerkProvider>
  );
}
