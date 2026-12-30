'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { IconArrowsDiagonal, IconChevronLeft, IconHistory, IconLayoutSidebar, IconPlus, IconTrash } from '@tabler/icons-react'
import { sidebarHint, useSidebar } from '@/components/admin/Sidebar'
import { getActiveSlide } from '@/lib/mockup'
import { toast } from '@/lib/toast'
import { ago } from './ago'
import { ExportMenu } from './ExportMenu'
import { LightMode } from './LightMode'
import css from './studio.module.css'
import { Preview } from './Preview'
import { deleteDoc, listDocs, type SavedDoc } from './storage'
import { IconButton, Pill, Popover, cx, usePopover } from './ui'
import type { FilmExport } from './useFilmExport'
import { useStudio, type SaveStatus } from './useStudio'

const STATUS: Record<SaveStatus, { label: string; color: string; hint: string }> = {
  empty: { label: 'Panel', color: '#ff4444', hint: 'Nada que guardar todavía' },
  pending: { label: 'Panel', color: '#facc15', hint: 'Guardando…' },
  saved: { label: 'Panel', color: '#22c55e', hint: 'Guardado en este navegador' },
  error: { label: 'Panel', color: '#ff4444', hint: 'No se ha podido guardar en este navegador' },
}

export function LeftHeader({ onNew }: { onNew: () => void }) {
  const { saveStatus } = useStudio()
  const sidebar = useSidebar()
  const status = STATUS[saveStatus]
  return (
    <header className="shrink-0 px-1.5 pt-1.5 flex gap-1.5">
      <Pill>
        {sidebar && !sidebar.open && (
          <IconButton title={sidebarHint(sidebar.open)} aria-expanded={sidebar.open} onClick={sidebar.toggle} className="max-lg:hidden text-[var(--ink-2)] hover:text-[var(--ink)]">
            <IconLayoutSidebar size={17} />
          </IconButton>
        )}
        <Link href="/admin" title={`Volver al panel · ${status.hint}`} className="relative h-8 pl-1.5 pr-3.5 flex items-center gap-1 rounded-[6px] text-[14px] text-[var(--ink-2)] hover:bg-[var(--over)] hover:text-[var(--ink)]">
          <IconChevronLeft size={16} />
          {status.label}
          <span className="absolute right-1.5 top-1 size-1.5 rounded-full transition-colors" style={{ background: status.color }} />
          <span className="sr-only" role="status">
            {status.hint}
          </span>
        </Link>
      </Pill>
      <Pill className="flex-1">
        <button type="button" onClick={onNew} aria-haspopup="dialog" title="Empezar otro mockup; el actual queda en Recientes" className="h-8 w-full pr-2 flex items-center justify-center gap-1 rounded-[6px] bg-[#f0f0f0] text-[14px] text-black transition hover:bg-white active:scale-[0.97]">
          <IconPlus size={17} />
          Nuevo
        </button>
      </Pill>
    </header>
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
      <IconButton ref={ref} title="Recientes" active={open} onClick={open ? close : load}>
        <IconHistory size={17} />
      </IconButton>
      <Popover open={open} onClose={close} anchor={ref} side="left" width={300} title="Recientes" align="start">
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

export function RightHeader({ film, onPreview }: { film: FilmExport; onPreview: () => void }) {
  const { doc } = useStudio()
  const preview = useCallback(() => onPreview(), [onPreview])
  return (
    <header className={cx(css.exportBar, 'shrink-0 px-1.5 pt-1.5 flex justify-between gap-1.5')}>
      <Pill>
        {doc.animated && <LightMode />}
        <Recents />
        <IconButton title="Vista previa (F)" onClick={preview}>
          <IconArrowsDiagonal size={17} />
        </IconButton>
      </Pill>
      <ExportMenu film={film} />
    </header>
  )
}
