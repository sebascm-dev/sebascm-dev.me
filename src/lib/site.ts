/**
 * Dirección pública del sitio. Vercel expone el dominio de producción (sin protocolo), así que un
 * dominio propio se recoge al conectarlo, sin tocar código.
 */
export const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : 'https://sebascm-dev.vercel.app'
