// Banco de pruebas de la agenda (`pnpm dev:agenda-fixture`): solo en desarrollo, sin Clerk y con una API ficticia
const agendaFixture = process.env.NODE_ENV === 'development' && process.env.AGENDA_FIXTURE === '1';

const securityHeaders = [
  // Nadie puede mostrar el portal dentro de otra página (clickjacking)
  { key: 'X-Frame-Options', value: 'DENY' },
  // Sin `script-src`: con Next y Clerk exige un nonce por request; va aparte
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Las direcciones llevan identificadores de pacientes: a otros sitios solo va el dominio
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ...(process.env.NODE_ENV === 'production' ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : []),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // @medicalos/ui se consume como TypeScript fuente (solo lo usa Next); el resto se compila con tsup
  transpilePackages: ['@medicalos/ui'],
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: securityHeaders }],
  ...(agendaFixture && { allowedDevOrigins: ['*.localhost'] }),
  turbopack: {
    ...(agendaFixture && {
      resolveAlias: {
        '@clerk/nextjs':        './fixtures/agenda/clerk-client.tsx',
        '@clerk/nextjs/server': './fixtures/agenda/clerk-server.ts',
      },
    }),
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'] },
    },
  },
};

export default nextConfig;
