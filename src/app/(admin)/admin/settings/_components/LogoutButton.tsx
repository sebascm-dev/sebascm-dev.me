'use client'

import { IconLogout } from '@tabler/icons-react'
import { useLogout } from '@/components/admin/useLogout'
import { Button } from '@/components/admin/ui'
import { useConfirm } from '@/components/admin/ui/Confirm'

/** Botón de cierre de sesión en /admin/settings con confirmación y aviso de pestaña antigua. */
export function LogoutButton() {
  const [leaving, leave] = useLogout()
  const ask = useConfirm()

  return (
    <Button
      type="button"
      pending={leaving}
      icon={<IconLogout size={16} aria-hidden="true" />}
      onClick={() =>
        ask({
          title: '¿Cerrar sesión?',
          description: 'Tendrás que volver a entrar para usar el panel. Si tienes cambios sin guardar, se pierden.',
          action: 'Cerrar sesión',
          onConfirm: leave,
        })
      }
    >
      {leaving ? 'Cerrando sesión…' : 'Cerrar sesión'}
    </Button>
  )
}
