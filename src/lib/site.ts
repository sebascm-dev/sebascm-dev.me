/**
 * Dirección pública del sitio. Vercel expone el dominio de producción (sin protocolo), así que un
 * dominio propio se recoge al conectarlo, sin tocar código.
 */
export const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : 'https://sebascm-dev.vercel.app'

/** Repositorio de este portfolio: cuenta en la gráfica, pero no se enseña como proyecto (ya estás en él) */
export const siteRepoId = 'R_kgDOR7gZkA'
