import { unstable_isUnrecognizedActionError as isOldVersion } from 'next/navigation'

/** Tras un despliegue, una pestaña abierta llama a acciones que ya no existen. No es un fallo de lo que se estaba haciendo. */
export const problem = (error: unknown, text: string, kept = '') =>
  isOldVersion(error)
    ? 'Hay una versión nueva del panel. Copia lo que no hayas guardado en la ficha y recarga la página.' + kept
    : text
