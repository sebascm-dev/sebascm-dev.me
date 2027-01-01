'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { setRepoVisible } from '@/app/actions/projects'
import { problem } from '@/components/admin/old-version'
import { Switch } from '@/components/admin/ui'
import { toast } from '@/lib/toast'

/** Publica o esconde una ficha sin entrar en su editor. */
export function VisibleSwitch({ repoId, name, visible }: { repoId: string; name: string; visible: boolean }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const toggle = () =>
    startTransition(async () => {
      try {
        const result = await setRepoVisible(repoId, !visible)
        if (!result.success) return void toast.error(result.error ?? 'No se pudo cambiar la visibilidad.')
        toast.success(visible ? `«${name}» ya no se ve en la web.` : `«${name}» ya se ve en la web.`)
        router.refresh()
      } catch (error) {
        toast.error(problem(error, 'Error de conexión. Recarga la página para ver cómo ha quedado.'))
      }
    })

  return (
    <Switch
      role="switch"
      aria-label={`Mostrar ${name} en la web`}
      title={visible ? 'Quitar de la web' : 'Mostrar en la web'}
      // Mientras se guarda ya se enseña el estado nuevo.
      checked={isPending ? !visible : visible}
      disabled={isPending}
      onChange={toggle}
    />
  )
}
