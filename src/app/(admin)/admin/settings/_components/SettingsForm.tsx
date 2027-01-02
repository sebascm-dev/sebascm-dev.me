'use client'

import { startTransition, useActionState, useEffect, useState } from 'react'
import { IconChartLine } from '@tabler/icons-react'
import type { InferSelectModel } from 'drizzle-orm'
import { updateSettings, type SettingsActionResult } from '@/app/actions/settings'
import { warnOldVersion } from '@/components/admin/old-version'
import { useUnsavedGuard } from '@/components/admin/useUnsavedGuard'
import { Button, Card, CardFooter, CardTitle, Switch } from '@/components/admin/ui'
import type { settings } from '@/lib/schema'
import { toast } from '@/lib/toast'

type Settings = InferSelectModel<typeof settings>

const initialState: SettingsActionResult = { success: false }

async function save(previous: SettingsActionResult, data: FormData) {
  try {
    return await updateSettings(previous, data)
  } catch (error) {
    warnOldVersion(error, 'Error de conexión al guardar los ajustes.')
    return initialState
  }
}

export function SettingsForm({ initialData }: { initialData: Settings | null }) {
  const saved = initialData?.activityTooltipEnabled ?? true
  const [tooltip, setTooltip] = useState(saved)
  const [state, formAction, pending] = useActionState(save, initialState)
  useUnsavedGuard(tooltip !== saved)

  useEffect(() => {
    if (state.success) toast.success('Ajustes guardados')
    else if (state.error) toast.error(state.error)
  }, [state])

  return (
    <Card aria-labelledby="hero-title">
      <CardTitle id="hero-title" icon={IconChartLine}>
        Gráfica de la portada
      </CardTitle>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          startTransition(() => formAction(data))
        }}
      >
        <label className="flex cursor-pointer items-center justify-between gap-6 p-4 sm:p-5">
          <span>
            <span className="block font-medium">Ficha de actividad</span>
            <span className="mt-1 block text-[13px] leading-relaxed text-muted">
              Al pasar el ratón por la gráfica, enseña los commits de ese día.
            </span>
          </span>
          <Switch
            name="activityTooltipEnabled"
            value="true"
            aria-label="Ficha de actividad"
            checked={tooltip}
            disabled={pending}
            onChange={(event) => setTooltip(event.target.checked)}
          />
        </label>
        <CardFooter>
          <span>{tooltip === saved ? 'El cambio se ve en la web en cuanto lo guardas.' : 'Tienes un cambio sin guardar.'}</span>
          <Button type="submit" size="sm" variant={tooltip === saved ? 'secondary' : 'primary'} pending={pending}>
            {pending ? 'Guardando…' : 'Guardar ajustes'}
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
