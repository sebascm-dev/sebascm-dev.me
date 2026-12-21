import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Mantiene las rutas dinámicas del panel en la caché del router cliente 60 s
    // (0 ms al cambiar entre pestañas; las mutaciones invalidan al instante con revalidatePath/updateTag).
    staleTimes: {
      dynamic: 60,
      static: 300,
    },
    optimizePackageImports: ['framer-motion', 'recharts', '@tabler/icons-react', 'react-icons'],
    serverActions: {
      bodySizeLimit: '5mb',
    },
  },
  images: {
    remotePatterns: [
      {
        // Las imágenes se sirven por /api/images, en el propio dominio — evita las IPs
        // anycast de Cloudflare bloqueadas en España (ver R2_PUBLIC_URL)
        protocol: 'https',
        hostname: 'sebascm-dev.com',
      },
      {
        protocol: 'https',
        hostname: 'www.sebascm-dev.com',
      },
      {
        protocol: 'https',
        hostname: '*.vercel.app',
      },
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
      {
        // Dominios viejos — se mantienen por si queda alguna URL sin migrar
        protocol: 'https',
        hostname: 'sebascm.me',
      },
      {
        protocol: 'https',
        hostname: 'www.sebascm.me',
      },
      {
        protocol: 'https',
        hostname: 'cdn.sebascm.me',
      },
      {
        protocol: 'https',
        hostname: '*.r2.dev',
      },
    ],
  },
};

export default nextConfig;
