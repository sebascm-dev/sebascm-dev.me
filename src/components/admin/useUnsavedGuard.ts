'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useConfirm } from './ui/Confirm'

/**
 * Avisa antes de perder cambios: al cerrar la pestaña, con el aviso del
 * navegador, y al pulsar cualquier enlace del panel, con el nuestro.
 */
export function useUnsavedGuard(dirty: boolean) {
  const router = useRouter()
  const ask = useConfirm()

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null
      const elsewhere = event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0 || link?.target === '_blank'
      if (!link || elsewhere || event.defaultPrevented || link.origin !== location.origin) return
      if (link.pathname === location.pathname) return
      // `Link` no navega si el clic llega cancelado; los menús sí se enteran y se cierran.
      event.preventDefault()
      const to = link.pathname + link.search
      ask({
        title: '¿Salir sin guardar?',
        description: 'Tienes cambios sin guardar. Si sales ahora, se pierden.',
        action: 'Salir sin guardar',
        danger: true,
        onConfirm: () => router.push(to),
      })
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty, router, ask])
}
