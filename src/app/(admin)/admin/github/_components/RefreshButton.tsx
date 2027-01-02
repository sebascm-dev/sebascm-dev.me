'use client'

import { useTransition } from 'react'
import { IconRefresh } from '@tabler/icons-react'
import { warnOldVersion } from '@/components/admin/old-version'
import { Button } from '@/components/admin/ui'
import { refreshGithub } from '../actions'

export function RefreshButton() {
  const [isPending, startTransition] = useTransition()

  return (
    <Button
      size="sm"
      icon={<IconRefresh size={15} aria-hidden="true" />}
      pending={isPending}
      onClick={() =>
        startTransition(async () => {
          try {
            await refreshGithub()
          } catch (error) {
            warnOldVersion(error, 'No se pudo actualizar GitHub ahora mismo. Inténtalo de nuevo.')
          }
        })
      }
    >
      {isPending ? 'Actualizando…' : 'Actualizar'}
    </Button>
  )
}
