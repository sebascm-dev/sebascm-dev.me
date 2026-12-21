'use client'

import { useLinkStatus } from 'next/link'

/**
 * Indicador sutil con retraso de 120 ms: nunca parpadea en navegaciones instantáneas
 * desde caché y solo aparece si un cambio de URL tarda en responder del servidor.
 */
export function LinkPendingHint() {
  const { pending } = useLinkStatus()
  if (!pending) return null

  return (
    <span
      aria-hidden="true"
      className="link-pending-dot ml-auto inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#22d3ee]"
    />
  )
}
