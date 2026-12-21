'use client'

import { startTransition, useActionState, useEffect, useState } from 'react'
import { toast } from '@/lib/toast'
import { IconDeviceFloppy, IconChartLine, IconLock } from '@tabler/icons-react'
import { updateSettings, type SettingsActionResult } from '@/app/actions/settings'
import type { settings } from '@/lib/schema'
import type { InferSelectModel } from 'drizzle-orm'

type Settings = InferSelectModel<typeof settings>

const initialState: SettingsActionResult = { success: false }

function SaveButton({ pending }: { pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="cursor-pointer inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#22d3ee] text-black text-sm font-semibold rounded-lg hover:bg-[#06b6d4] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <IconDeviceFloppy size={16} />
      {pending ? 'Guardando...' : 'Guardar ajustes'}
    </button>
  )
}

type Repo = { id: string; name: string; isPrivate: boolean }

export function SettingsForm({ initialData, repos }: { initialData: Settings | null; repos: Repo[] | null }) {
  const [selected, setSelected] = useState(() =>
    repos?.filter((repo) => initialData?.activityRepoIds.includes(repo.id)).map((repo) => repo.id) ?? []
  )
  const [tooltip, setTooltip] = useState(initialData?.activityTooltipEnabled ?? true)
  const [state, formAction, pending] = useActionState(updateSettings, initialState)

  useEffect(() => {
    if (state.success) toast.success('Ajustes guardados correctamente.')
    else if (state.error) toast.error(state.error)
  }, [state])

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        startTransition(() => formAction(data))
      }}
    >
      <fieldset id="actividad" disabled={pending} className="rounded-lg border border-white/10 p-4">
        <legend className="px-1 text-sm font-medium text-white">Proyectos de la gráfica pública</legend>
        {repos === null ? (
          <p role="alert" className="text-sm text-amber-300">
            No se pudo cargar GitHub. Recarga la página para editar los proyectos. Se mantiene tu selección.
          </p>
        ) : (
          <>
            <input type="hidden" name="editActivityRepos" value="true" />
            <p className="text-xs leading-relaxed text-gray-400">
              Solo se mostrarán los proyectos marcados. Si eliges uno privado, su nombre y sus cifras de actividad
              serán públicos. Los repositorios nuevos quedarán ocultos.
            </p>
            <div className="my-3 flex flex-wrap items-center gap-3 text-xs">
              <span aria-live="polite" className="mr-auto text-gray-300">
                {selected.length ? `${selected.length} de ${repos.length} seleccionados` : 'Gráfica oculta'}
              </span>
              <button type="button" onClick={() => setSelected(repos.filter((repo) => !repo.isPrivate).map((repo) => repo.id))}
                className="cursor-pointer text-cyan-300 hover:underline">Solo públicos</button>
              <button type="button" onClick={() => setSelected([])}
                className="cursor-pointer text-gray-300 hover:underline">Desmarcar todos</button>
            </div>
            <div className="max-h-80 divide-y divide-white/5 overflow-y-auto rounded-md border border-white/10">
              {repos.map(({ id, name, isPrivate }) => (
                <label key={id} className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-white/5 has-checked:bg-cyan-400/5">
                  <input type="checkbox" name="activityRepoIds" value={id} checked={selected.includes(id)}
                    onChange={(event) => setSelected(event.target.checked ? [...selected, id] : selected.filter((item) => item !== id))}
                    className="size-4 shrink-0 cursor-pointer accent-cyan-400" />
                  <span className="min-w-0 flex-1 break-all font-mono text-xs text-gray-200">{name}</span>
                  {isPrivate && <span className="flex items-center gap-1 text-xs text-gray-400"><IconLock size={13} />Privado</span>}
                </label>
              ))}
            </div>
            <p className="mt-3 text-xs text-gray-400">Si guardas sin marcar proyectos, se ocultará la gráfica completa.</p>
          </>
        )}
      </fieldset>

      <section className="border border-[#1a1a1a] rounded-lg p-4 flex items-start gap-4">
        <div className="mt-0.5 shrink-0 w-9 h-9 rounded-lg bg-[#111] border border-[#1a1a1a] flex items-center justify-center text-gray-500">
          <IconChartLine size={16} />
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm text-white font-medium">Ficha de actividad</p>
          <p className="mt-1 text-xs text-gray-400 leading-relaxed">
            Muestra el detalle de los commits al pasar el ratón por la gráfica.
          </p>
        </div>

        <label className="relative inline-flex items-center cursor-pointer h-[38px] w-16 shrink-0">
          <input
            type="checkbox"
            name="activityTooltipEnabled"
            value="true"
            aria-label="Ficha de actividad"
            checked={tooltip}
            disabled={pending}
            onChange={(event) => setTooltip(event.target.checked)}
            className="sr-only peer"
          />
          <div className="w-16 h-[38px] bg-[#111] border border-[#1a1a1a] rounded-lg peer-focus-visible:ring-2 peer-focus-visible:ring-white peer-checked:bg-[#22d3ee] peer-checked:border-[#22d3ee] transition-colors duration-200" />
          <div className="absolute left-[5px] top-1/2 -translate-y-1/2 w-[14px] h-[26px] bg-white/30 rounded-md shadow transition-all duration-200 peer-checked:translate-x-[40px] peer-checked:bg-white" />
        </label>
      </section>

      <SaveButton pending={pending} />
    </form>
  )
}
