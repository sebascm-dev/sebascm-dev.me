import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Mantiene las rutas dinámicas del panel en la caché del router cliente 5 min (alineado con revalidate: 300;
    // las mutaciones invalidan al instante con updateTag/revalidatePath/router.refresh).
    staleTimes: {
      dynamic: 300,
      static: 300,
    },
    // Empaqueta _tree + __PAGE__ de rutas como /login (~2.3 KB gz) en una sola petición de prefetch
    // en lugar de hacer dos idas y vueltas secuenciales.
    prefetchInlining: {
      maxSize: 16384,
      maxBundleSize: 32768,
    },
    // Evita mezclar los módulos CSS y fuentes del estudio de mockups con las fichas públicas /proyectos/[slug]
    cssChunking: {
      type: 'graph',
      requestCost: 12000,
      weightDistribution: 0.5,
    },
    optimizePackageImports: ['framer-motion', '@tabler/icons-react', 'react-icons'],
    serverActions: {
      bodySizeLimit: '5mb',
    },
  },
  async headers() {
    return [
      {
        source: '/images/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=604800, stale-while-revalidate=2592000',
          },
        ],
      },
      {
        source: '/sounds/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=604800, stale-while-revalidate=2592000',
          },
        ],
      },
    ];
  },
  images: {
    // Las capturas de las fichas llevan letra pequeña: a 75 se emborrona
    qualities: [75, 90],
    // Las imágenes en R2 ya son WebP; recodificar a AVIF al vuelo añade ~450-600 ms por MISS con mínimo ahorro
    formats: ['image/webp'],
    // Las keys llevan UUID/timestamp y no cambian: evita re-optimizaciones cada 4 h
    minimumCacheTTL: 31536000,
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
