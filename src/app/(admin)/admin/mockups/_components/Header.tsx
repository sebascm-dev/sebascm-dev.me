'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { IconArrowsDiagonal, IconCheck, IconChevronLeft, IconCircleArrowDown, IconCopy, IconHistory, IconLoader2, IconPlus, IconTrash, IconUpload, type Icon } from '@tabler/icons-react'
import { EXPORT_FORMATS, EXPORT_SCALES, formatResolution, getActiveSlide, qualityLabel, resolveOutputSize, slideHasContent } from '@/lib/mockup'
import { toast } from '@/lib/toast'
import { ago } from './ago'
import css from './studio.module.css'
import { Preview } from './Preview'
import { deleteDoc, listDocs, type SavedDoc } from './storage'
import { Divider, IconButton, Pill, Popover, Section, Segmented, cx, usePopover } from './ui'
import { useStudio, type SaveStatus } from './useStudio'

const STATUS: Record<SaveStatus, { label: string; color: string; hint: string }> = {
  empty: { label: 'Panel', color: '#ff4444', hint: 'Nada que guardar todavía' },
  pending: { label: 'Panel', color: '#facc15', hint: 'Guardando…' },
  saved: { label: 'Panel', color: '#22c55e', hint: 'Guardado en este navegador' },
  error: { label: 'Panel', color: '#ff4444', hint: 'No se ha podido guardar en este navegador' },
}

export function LeftHeader() {
  const { saveStatus, newDoc } = useStudio()
  const status = STATUS[saveStatus]
  return (
    <header className="shrink-0 px-1.5 pt-1.5 flex gap-1.5">
      <Pill>
        <Link href="/admin" title={`Volver al panel · ${status.hint}`} className="relative h-8 pl-1.5 pr-3.5 flex items-center gap-1 rounded-full text-[14px] text-[var(--ink-2)] hover:bg-[#222] hover:text-[var(--ink)]">
          <IconChevronLeft size={16} />
          {status.label}
          <span className="absolute right-1.5 top-1 size-1.5 rounded-full transition-colors" style={{ background: status.color }} />
          <span className="sr-only" role="status">
            {status.hint}
          </span>
        </Link>
      </Pill>
      <Pill className="flex-1">
        <button type="button" onClick={newDoc} title="Empezar otro mockup; el actual queda en Recientes" className="h-8 w-full pr-2 flex items-center justify-center gap-1 rounded-full bg-[#f0f0f0] text-[14px] text-black transition hover:bg-white active:scale-[0.97]">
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
                className={cx('block w-full rounded-[12px] overflow-hidden bg-[var(--control)] text-left hover:brightness-110', item.id === doc.id && 'shadow-[0_0_0_2px_var(--panel),0_0_0_3px_#f0f0f0]')}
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
                className={cx('absolute right-1.5 top-1.5 h-7 min-w-7 px-1.5 grid place-items-center rounded-full text-[11px] transition-opacity focus-visible:opacity-100 group-hover:opacity-100', confirming === item.id ? 'bg-[#ff4444] opacity-100' : 'bg-black/70 opacity-0')}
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

/** What there is to export: every slide with something in it, or the one on the canvas. */
type Scope = 'all' | 'one'

function ExportButton({ icon: Glyph, busy = false, disabled, onClick, children }: { icon: Icon; busy?: boolean; disabled: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="h-10 flex items-center justify-center gap-2 rounded-full bg-white/[0.12] text-[15px] font-medium transition hover:bg-white/[0.2] active:scale-[0.98] disabled:opacity-60">
      {busy ? <IconLoader2 size={18} className="animate-spin" /> : <Glyph size={18} />}
      {children}
    </button>
  )
}

function ExportMenu() {
  const { doc, slide, state, changeDoc, exporting, download, copy } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const [done, setDone] = useState<'copy' | 'download' | null>(null)
  const [chosen, setScope] = useState<Scope>('all')
  const output = resolveOutputSize(state.width, state.height, state.exportScale)
  const ready = doc.slides.filter(slideHasContent)
  const scope = ready.length > 1 ? chosen : 'one'
  // Format and quality belong to the whole document: exporting several slides
  // each in its own format would only be confusing.
  const set = (patch: Partial<Pick<typeof state, 'exportFormat' | 'exportScale'>>) =>
    changeDoc((d) => ({ ...d, slides: d.slides.map((s) => ({ ...s, state: { ...s.state, ...patch } })) }))

  const finish = async (kind: 'copy' | 'download', action: Promise<boolean>) => {
    if (!(await action)) return
    setDone(kind)
    setTimeout(() => setDone(null), 1600)
  }

  return (
    <>
      <button ref={ref} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} className={cx(css.edge, 'h-9 px-3.5 flex items-center gap-1.5 rounded-full bg-[var(--control)] text-[14px] transition-colors hover:bg-[#1c1c1c]')}>
        {exporting ? <IconLoader2 size={17} className="animate-spin" /> : <IconUpload size={17} />}
        Exportar
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="bottom" width={240} title="Exportar" align="end" bare dark>
        <div className="p-3 grid grid-cols-1 gap-3">
          {ready.length > 1 && (
            <Segmented
              raised
              label="Qué exportar"
              options={[
                { id: 'all' as Scope, label: 'Todas' },
                { id: 'one' as Scope, label: `Diapositiva ${doc.slides.findIndex(({ id }) => id === slide.id) + 1}` },
              ]}
              value={scope}
              onChange={setScope}
            />
          )}
          <Section title="Formato">
            <Segmented raised label="Formato" options={EXPORT_FORMATS} value={state.exportFormat} onChange={(exportFormat) => set({ exportFormat })} />
          </Section>
          <Section title="Calidad">
            <Segmented
              raised
              label="Calidad"
              height={56}
              options={EXPORT_SCALES.map((scale) => ({
                id: scale,
                title: `${scale}x`,
                label: (
                  <span className="block text-[18px] leading-6">
                    {scale}
                    <span className="text-[15px]">×</span>
                    <span className="block text-[11px] leading-[14px]">{qualityLabel(resolveOutputSize(state.width, state.height, scale).width)}</span>
                  </span>
                ),
              }))}
              value={state.exportScale}
              onChange={(exportScale) => set({ exportScale })}
            />
          </Section>
          <div className="h-[38px] px-3 flex items-center justify-between rounded-[14px] border border-white/[0.06] text-[11px] text-[var(--ink-3)]">
            Resolución final
            <span className="tabular-nums text-[var(--ink-2)]">{formatResolution(output)}</span>
          </div>
          <Divider />
          {scope === 'all' ? (
            <ExportButton icon={done === 'download' ? IconCheck : IconCircleArrowDown} busy={exporting} disabled={exporting} onClick={() => finish('download', download(doc.slides))}>
              {exporting ? 'Generando…' : done === 'download' ? 'Descargadas' : `Descargar las ${ready.length}`}
            </ExportButton>
          ) : (
            <>
              <ExportButton icon={done === 'copy' ? IconCheck : IconCopy} disabled={exporting} onClick={() => finish('copy', copy())}>
                {done === 'copy' ? 'Copiada' : 'Copiar imagen'}
              </ExportButton>
              <ExportButton icon={done === 'download' ? IconCheck : IconCircleArrowDown} busy={exporting} disabled={exporting} onClick={() => finish('download', download([slide]))}>
                {exporting ? 'Generando…' : done === 'download' ? 'Descargada' : 'Descargar'}
              </ExportButton>
            </>
          )}
        </div>
      </Popover>
    </>
  )
}

export function RightHeader({ onPreview }: { onPreview: () => void }) {
  const preview = useCallback(() => onPreview(), [onPreview])
  return (
    <header className={cx(css.exportBar, 'shrink-0 px-1.5 pt-1.5 flex justify-between gap-1.5')}>
      <Pill>
        <Recents />
        <IconButton title="Vista previa (F)" onClick={preview}>
          <IconArrowsDiagonal size={17} />
        </IconButton>
      </Pill>
      <ExportMenu />
    </header>
  )
}
