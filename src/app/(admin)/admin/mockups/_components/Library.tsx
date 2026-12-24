'use client'

/* eslint-disable @next/next/no-img-element -- in-memory data URLs */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { IconAlignCenter, IconCheck, IconDots, IconEye, IconEyeOff, IconPhotoPlus, IconPlus, IconSquare, IconTrash, IconVideoFilled, IconX } from '@tabler/icons-react'
import { clockTime } from '@/lib/mockup'
import { ago } from './ago'
import css from './studio.module.css'
import { EASE } from './motion'
import type { Capture } from './storage'
import { MenuItem, Popover, RING, SCREEN_FILES, Section, Segmented, cx, useFilesPicker, usePopover } from './ui'
import { useStudio } from './useStudio'

type Order = 'recent' | 'name'
type View = { square: boolean; bare: boolean; order: Order }

/** How it was left, for the next time it opens. */
let lastView: View = { square: false, bare: false, order: 'recent' }

const byName = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })
const count = (n: number) => (n === 1 ? '1 captura' : `${n} capturas`)

const round = 'grid place-items-center rounded-full bg-[var(--control)] transition-colors hover:bg-[#222]'

function ViewOption({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cx('h-14 grid place-content-center justify-items-center gap-1 rounded-[12px] text-[11px] transition-colors hover:bg-[#2c2c2c]', active ? 'bg-[var(--active)] text-[var(--ink)]' : 'text-[var(--ink-2)]')}>
      {icon}
      {label}
    </button>
  )
}

function ViewMenu({ view, onChange }: { view: View; onChange: (patch: Partial<View>) => void }) {
  const { ref, open, toggle, close } = usePopover()
  return (
    <>
      <button ref={ref} type="button" title="Vista" aria-label="Vista" aria-expanded={open} onClick={toggle} className={cx(round, 'size-9', open && 'bg-[#222]')}>
        <IconAlignCenter size={17} />
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="bottom" align="end" width={212} title="Vista" bare>
        <div className="p-3 grid gap-4">
          <Section title="Vista">
            <div className="grid grid-cols-2 gap-1.5">
              <ViewOption icon={<IconSquare size={17} />} label="Cuadrada" active={view.square} onClick={() => onChange({ square: !view.square })} />
              <ViewOption icon={view.bare ? <IconEye size={17} /> : <IconEyeOff size={17} />} label={view.bare ? 'Ver nombres' : 'Sin nombres'} active={view.bare} onClick={() => onChange({ bare: !view.bare })} />
            </div>
          </Section>
          <Section title="Orden">
            <Segmented
              label="Orden"
              options={[
                { id: 'recent', label: 'Recientes' },
                { id: 'name', label: 'Nombre' },
              ]}
              value={view.order}
              onChange={(order) => onChange({ order })}
            />
          </Section>
        </div>
      </Popover>
    </>
  )
}

type CardProps = {
  capture: Capture
  view: View
  /** The one on the device being edited. */
  used: boolean
  /** Whether it is one of the chosen ones, or null while there is nothing to choose. */
  chosen: boolean | null
  onClick: () => void
  onDelete: () => void
}

/** How long a video lasts, on the corner of its picture, that takes as much as it can of a square. */
function VideoBadge({ video: { duration, width, height }, square }: { video: NonNullable<Capture['video']>; square: boolean }) {
  const inset = (part: number) => `calc(${50 - 50 * (square ? 1 : Math.min(1, part))}% + 8px)`
  return (
    <span className="absolute h-[18px] px-1.5 flex items-center gap-1 rounded-full bg-black/70 text-[10.5px] tabular-nums pointer-events-none" style={{ right: inset(width / height), bottom: inset(height / width) }}>
      <IconVideoFilled aria-label="Vídeo," size={11} />
      {clockTime(duration)}
    </span>
  )
}

function CaptureCard({ capture, view, used, chosen, onClick, onDelete }: CardProps) {
  const { ref, open, toggle, close } = usePopover()
  return (
    <div className="group relative min-w-0">
      <button type="button" onClick={onClick} aria-pressed={chosen ?? used} title={capture.name} className="block w-full text-center">
        <span
          className={cx(
            'relative grid place-items-center aspect-square w-full rounded-[16px] p-1 transition-shadow',
            chosen ? 'shadow-[0_0_0_2px_#2f8bff]' : used ? 'shadow-[0_0_0_1.5px_#f0f0f0]' : 'group-hover:shadow-[0_0_0_1px_rgba(240,240,240,0.25)]',
          )}
        >
          <img src={capture.thumb ?? ''} alt="" draggable={false} className={cx('rounded-[12px]', view.square ? 'w-full h-full object-cover object-top' : 'max-w-full max-h-full')} style={{ maxHeight: 108 }} />
          {capture.video && <VideoBadge video={capture.video} square={view.square} />}
        </span>
        {!view.bare && (
          <span className="mt-1 block">
            <span className="block truncate text-[12px] leading-4 text-[var(--ink-2)]">{capture.name}</span>
            <span className="block text-[10.5px] leading-4 text-[var(--ink-3)]">{ago(capture.addedAt)}</span>
          </span>
        )}
      </button>
      {chosen !== null ? (
        <span aria-hidden className={cx('absolute right-1.5 top-1.5 size-5 grid place-items-center rounded-full pointer-events-none', chosen ? 'bg-[#2f8bff] text-white' : 'bg-black/60 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.6)]')}>
          {chosen && <IconCheck size={13} stroke={3} />}
        </span>
      ) : (
        <>
          <button ref={ref} type="button" title="Opciones" aria-label={`Opciones de ${capture.name}`} aria-expanded={open} onClick={toggle} className={cx(round, 'absolute -right-1 -top-1 size-7 shadow-[0_0_0_1px_rgba(240,240,240,0.1)] focus-visible:opacity-100 group-hover:opacity-100', open ? 'opacity-100' : 'opacity-0')}>
            <IconDots size={15} />
          </button>
          <Popover open={open} onClose={close} anchor={ref} side="bottom" align="start" width={190} title={capture.name} bare>
            <p className="px-4 pt-3 pb-2 truncate text-[12px] text-[var(--ink-2)]">{capture.name}</p>
            <div className="p-1.5 pt-0">
              <MenuItem
                danger
                onClick={() => {
                  close()
                  onDelete()
                }}
              >
                <IconTrash size={15} /> Eliminar
              </MenuItem>
            </div>
          </Popover>
        </>
      )}
    </div>
  )
}

/** Screenshots used before, over the settings, to put them on any device. */
export function Library() {
  const { libraryOpen } = useStudio()
  return <AnimatePresence>{libraryOpen && <LibraryPanel />}</AnimatePresence>
}

function LibraryPanel() {
  const { captures, slide, activeSlot, setLibraryOpen, loadScreenshots, pickCapture, removeCaptures } = useStudio()
  const { input, open } = useFilesPicker((files) => loadScreenshots(files), { accept: SCREEN_FILES })
  const [view, setView] = useState(lastView)
  const [chosen, setChosen] = useState<string[] | null>(null)
  const close = useCallback(() => setLibraryOpen(false), [setLibraryOpen])
  const used = slide.media[activeSlot].id
  const shown = useMemo(() => (view.order === 'name' ? [...captures].sort((a, b) => byName.compare(a.name, b.name)) : captures), [captures, view.order])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (chosen) setChosen(null)
      else close()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [chosen, close])

  const changeView = (patch: Partial<View>) => {
    lastView = { ...view, ...patch }
    setView(lastView)
  }

  return (
    <motion.aside
      aria-label="Biblioteca de capturas"
      className={cx(css.panel, css.library, css.edge, 'flex flex-col')}
      initial={{ opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -24 }}
      transition={EASE}
    >
      {input}
      <header className="shrink-0 h-[52px] px-3 flex items-center gap-2">
        <button type="button" title="Cerrar" aria-label="Cerrar la biblioteca" onClick={close} className={cx(round, 'size-9 mr-auto')}>
          <IconX size={17} />
        </button>
        {chosen ? (
          <>
            <span className="text-[14px]" role="status">
              {chosen.length === 1 ? '1 elegida' : `${chosen.length} elegidas`}
            </span>
            <button type="button" title="Terminar" aria-label="Terminar de elegir" onClick={() => setChosen(null)} className="size-9 grid place-items-center rounded-full bg-[#1f7bff] text-white hover:brightness-110">
              <IconCheck size={18} />
            </button>
          </>
        ) : (
          captures.length > 0 && (
            <>
              <ViewMenu view={view} onChange={changeView} />
              <button type="button" onClick={() => setChosen([])} className={cx(round, 'h-9 px-3.5 text-[13px]')}>
                Seleccionar
              </button>
            </>
          )
        )}
      </header>

      <div className={cx(css.scroll, 'min-h-0 flex-1 px-3.5 pt-3 pb-24')}>
        {shown.length === 0 ? (
          <div className="h-full grid place-content-center justify-items-center gap-2 text-center">
            <IconPhotoPlus size={28} className="text-[var(--ink-3)]" />
            <p className="max-w-44 text-[12px] leading-4 text-[var(--ink-3)]">Las capturas que uses se guardan aquí, en este navegador.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            {shown.map((capture) => (
              <CaptureCard
                key={capture.id}
                capture={capture}
                view={view}
                used={capture.id === used}
                chosen={chosen && chosen.includes(capture.id)}
                onClick={() => (chosen ? setChosen(chosen.includes(capture.id) ? chosen.filter((id) => id !== capture.id) : [...chosen, capture.id]) : pickCapture(capture))}
                onDelete={() => removeCaptures([capture.id])}
              />
            ))}
          </div>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-4 grid justify-items-center gap-1.5">
        {chosen ? (
          chosen.length > 0 && (
            <button
              type="button"
              onClick={() => {
                removeCaptures(chosen)
                setChosen(null)
              }}
              className="h-10 px-4 flex items-center gap-2 rounded-full bg-[#ff4444] text-[13px] text-white shadow-[0_8px_24px_rgba(0,0,0,0.5)] hover:brightness-110"
            >
              <IconTrash size={16} />
              Eliminar {count(chosen.length)}
            </button>
          )
        ) : (
          <button type="button" title="Añadir capturas" aria-label="Añadir capturas" onClick={open} className={cx(css.edge, 'h-10 w-24 grid place-items-center rounded-full bg-[#0e0e0e] shadow-[0_8px_24px_rgba(0,0,0,0.5)] transition-colors hover:bg-[#222]', captures.length === 0 && RING)}>
            <IconPlus size={18} />
          </button>
        )}
      </div>
    </motion.aside>
  )
}
