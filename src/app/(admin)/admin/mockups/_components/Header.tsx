'use client'

import { useState } from 'react'
import { IconArrowsDiagonal, IconHistory, IconPlus, IconTrash } from '@tabler/icons-react'
import { Button, Status } from '@/components/admin/ui'
import { PageHeader } from '@/components/admin/ui/Page'
import { getActiveSlide } from '@/lib/mockup'
import { toast } from '@/lib/toast'
import { ago } from './ago'
import { ExportMenu } from './ExportMenu'
import { LightMode } from './LightMode'
import css from './studio.module.css'
import { Preview } from './Preview'
import { deleteDoc, listDocs, type SavedDoc } from './storage'
import { Popover, cx, usePopover } from './ui'
import type { FilmExport } from './useFilmExport'
import { useStudio, type SaveStatus } from './useStudio'

const STATUS: Record<SaveStatus, string | null> = {
  empty: null,
  pending: 'Guardando…',
  saved: 'Guardado en este navegador',
  error: 'No se ha podido guardar',
}

/** On a phone there is room for no more than the dot that says it has gone wrong. */
function Saving() {
  const { saveStatus } = useStudio()
  const label = STATUS[saveStatus]
  return (
    <span role="status" className="shrink-0 text-[13px] text-faint max-md:contents">
      {saveStatus === 'error' ? (
        <Status tone="bad">
          <span className="max-md:sr-only">{label}</span>
        </Status>
      ) : (
        <span className="max-md:sr-only">{label}</span>
      )}
    </span>
  )
}

function Recents() {
  const { doc, openDoc, newDoc } = useStudio()
  const { ref, open, show, close } = usePopover()
  const [saved, setSaved] = useState<SavedDoc[] | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)

  const load = () => {
    setConfirming(null)
    show()
    listDocs()
      .then(setSaved)
      .catch(() => setSaved([]))
  }
  const remove = async (id: string) => {
    try {
      await deleteDoc(id)
      setSaved((list) => list?.filter((s) => s.id !== id) ?? null)
      // Left open, the next change would save it again.
      if (id === doc.id) newDoc()
    } catch {
      toast.error('No se ha podido eliminar.')
    }
  }

  return (
    <>
      <Button ref={ref} variant="ghost" size="sm" square title="Recientes" aria-label="Recientes" aria-haspopup="dialog" aria-expanded={open} className={cx(open && 'bg-active text-ink')} onClick={open ? close : load}>
        <IconHistory size={17} />
      </Button>
      <Popover open={open} onClose={close} anchor={ref} side="bottom" width={300} title="Recientes" align="end">
        {saved?.length === 0 && <p className="py-8 text-center text-[12px] leading-4 text-[var(--ink-3)]">Tus mockups se guardan solos en este navegador y aparecen aquí.</p>}
        {saved === null && <p className="py-8 text-center text-[12px] text-[var(--ink-3)]">Cargando…</p>}
        <div className="grid grid-cols-2 gap-2">
          {saved?.map((item) => (
            <div key={item.id} className="group relative">
              <button
                type="button"
                onClick={() => {
                  openDoc(item.doc)
                  close()
                }}
                aria-current={item.id === doc.id}
                className={cx('block w-full rounded-[8px] overflow-hidden bg-[var(--control)] text-left hover:brightness-110', item.id === doc.id && 'shadow-[0_0_0_2px_var(--panel),0_0_0_3px_#f0f0f0]')}
              >
                <Preview slide={getActiveSlide(item.doc)} width={134} height={96} />
                <span className="block px-2.5 py-1.5 text-[11px] text-[var(--ink-2)]">
                  {ago(item.updatedAt)}
                  {item.doc.slides.length > 1 && ` · ${item.doc.slides.length} diap.`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => (confirming === item.id ? remove(item.id) : setConfirming(item.id))}
                onBlur={() => setConfirming(null)}
                className={cx('absolute right-1.5 top-1.5 h-7 min-w-7 px-1.5 grid place-items-center rounded-[6px] text-[11px] transition-opacity focus-visible:opacity-100 group-hover:opacity-100', confirming === item.id ? 'bg-[#ff4444] opacity-100' : 'bg-black/70 opacity-0')}
              >
                {confirming === item.id ? '¿Eliminar?' : <IconTrash size={13} aria-label="Eliminar" />}
              </button>
            </div>
          ))}
        </div>
      </Popover>
    </>
  )
}

/** The same header as any other page of the panel, with what is done with the whole mockup. */
export function StudioHeader({ film, onNew, onPreview }: { film: FilmExport; onNew: () => void; onPreview: () => void }) {
  const { doc } = useStudio()
  return (
    <div className={css.top}>
      <PageHeader
        title="Mockups"
        back
        status={<Saving />}
        actions={
          <>
            <div className="flex items-center">
              {doc.animated && <LightMode />}
              <Recents />
              <Button variant="ghost" size="sm" square title="Vista previa (F)" aria-label="Vista previa (F)" onClick={onPreview}>
                <IconArrowsDiagonal size={17} />
              </Button>
            </div>
            <Button size="sm" icon={<IconPlus size={16} />} title="Empezar otro mockup; el actual queda en Recientes" aria-haspopup="dialog" onClick={onNew}>
              <span className="max-sm:sr-only">Nuevo</span>
            </Button>
            <ExportMenu film={film} />
          </>
        }
      />
    </div>
  )
}
