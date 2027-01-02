import { unstable_isUnrecognizedActionError as isOldVersion, unstable_rethrow } from 'next/navigation'
import { toast } from '@/lib/toast'

// Tras un despliegue, una pestaña abierta llama a acciones que ya no existen. No es un fallo de lo que se estaba haciendo.
const NOTICE = 'Hay una versión nueva del panel. Copia lo que no hayas guardado y recarga la página.'

/** Qué decir de un fallo: el aviso si la pestaña es antigua y, si no, `text`. */
export const problem = (error: unknown, text: string, kept = '') => (isOldVersion(error) ? NOTICE + kept : text)

/** Para las acciones que no explican sus fallos. Deja pasar redirecciones/notFound de Next.js; con `fallback` muestra aviso en vez de romper la página. */
export function warnOldVersion(error: unknown, fallback?: string) {
  unstable_rethrow(error)
  if (isOldVersion(error)) {
    toast.error(NOTICE)
    return
  }
  if (fallback) {
    toast.error(fallback)
    return
  }
  throw error
}
