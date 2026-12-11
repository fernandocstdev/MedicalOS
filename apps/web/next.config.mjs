// Banco de pruebas de la agenda (`pnpm dev:agenda-fixture`): solo en desarrollo, sin Clerk y con una API ficticia
const agendaFixture = process.env.NODE_ENV === 'development' && process.env.AGENDA_FIXTURE === '1';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // @medicalos/ui se consume como TypeScript fuente (solo lo usa Next); el resto se compila con tsup
  transpilePackages: ['@medicalos/ui'],
  poweredByHeader: false,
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
