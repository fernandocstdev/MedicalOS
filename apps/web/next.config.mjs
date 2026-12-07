/** @type {import('next').NextConfig} */
const nextConfig = {
  // @medicalos/ui se consume como TypeScript fuente (solo lo usa Next); el resto se compila con tsup
  transpilePackages: ['@medicalos/ui'],
  poweredByHeader: false,
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'] },
    },
  },
};

export default nextConfig;
