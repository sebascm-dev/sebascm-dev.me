import { unstable_isUnrecognizedActionError as isOldVersion } from 'next/navigation'
import { toast } from '@/lib/toast'

// Tras un despliegue, una pestaña abierta llama a acciones que ya no existen. No es un fallo de lo que se estaba haciendo.
const NOTICE = 'Hay una versión nueva del panel. Copia lo que no hayas guardado y recarga la página.'

/** Qué decir de un fallo: el aviso si la pestaña es antigua y, si no, `text`. */
export const problem = (error: unknown, text: string, kept = '') => (isOldVersion(error) ? NOTICE + kept : text)

/** Para las acciones que no explican sus fallos. El resto sigue su curso: una redirección del servidor también llega como error. */
export function warnOldVersion(error: unknown) {
  if (!isOldVersion(error)) throw error
  toast.error(NOTICE)
}
