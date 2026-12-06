/** @type {import('next').NextConfig} */
const nextConfig = {
  // Los paquetes del workspace se publican como TypeScript fuente
  transpilePackages: ['@medicalos/types', '@medicalos/ui'],
  poweredByHeader: false,
};

export default nextConfig;
