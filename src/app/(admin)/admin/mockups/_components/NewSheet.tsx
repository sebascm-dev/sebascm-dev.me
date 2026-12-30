'use client'

/* eslint-disable @next/next/no-img-element -- in-memory data URLs */

// What comes from the side to start another mockup: from nothing, as pictures
// or as a film, or from one of the films ready made, with one's own screenshots.

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { AnimatePresence, motion, useIsPresent } from 'framer-motion'
import { IconPhoto, IconPlus, IconVideo, IconX } from '@tabler/icons-react'
import { FILM_CATEGORIES, FILM_TEMPLATES, createDoc, createFilm, findSize, setAnimated, shotsOf, type FilmSource, type FilmTemplate, type SlotMedia } from '@/lib/mockup'
import { toast } from '@/lib/toast'
import { FilmCard, FilmView, drawFilm, useLively } from './FilmGallery'
import { Preview } from './Preview'
import { readCapture, type Capture } from './storage'
import css from './studio.module.css'
import { Popover, SCREEN_FILES, cx, useFilesPicker, useModal, usePopover } from './ui'
import { useStudio } from './useStudio'

/** As the studio does, that goes aside at the same time. */
const SLIDE = { duration: 0.5, ease: [0.22, 1, 0.36, 1] } as const
const AWAY = { x: -754, opacity: 0, filter: 'blur(10px)' }

const TILE = { width: 220, height: 124 }
/** The pictures wait for the sheet to be almost where it goes. */
const CARD = { height: 180, after: 300 }
const HEADING = 'text-[19px] font-medium leading-[26px]'

// ─── From nothing ───────────────────────────────────────────────────────────

/** @param children What is seen in it under the pointer, some ms after it came. */
function Tile({ label, icon, onClick, children }: { label: string; icon: ReactNode; onClick: () => void; children: (time: number) => ReactNode }) {
  const { over, time, lively } = useLively()
  return (
    <button type="button" onClick={onClick} {...lively} className="min-w-0 flex-[0_1_220px] grid grid-cols-1 justify-items-center gap-2.5 transition-transform active:scale-[0.98]">
      <span className={cx(css.edge, 'w-full grid place-items-center overflow-hidden rounded-[16px] bg-[var(--panel)]')} style={{ height: TILE.height }}>
        {icon}
        {over && (
          <motion.span className="absolute inset-0 grid place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {children(time ?? 0)}
          </motion.span>
        )}
      </span>
      <span className="text-[15px] font-medium leading-5">{label}</span>
    </button>
  )
}

const WIDE = { ...findSize('16:9')!, sizeId: '16:9' }
const byId = (id: string) => FILM_TEMPLATES.find((template) => template.id === id)!

function Tiles({ source, onStart }: { source: FilmSource; onStart: (animated: boolean) => void }) {
  const picture = useMemo(() => drawFilm(byId('launch'), source)[1], [source])
  const film = useMemo(() => drawFilm(byId('dusk'), { ...source, size: WIDE }), [source])
  return (
    <div className="p-5 flex gap-5">
      <Tile label="Imagen" icon={<IconPhoto size={28} />} onClick={() => onStart(false)}>
        {() => <Preview slide={picture} {...TILE} cover />}
      </Tile>
      <Tile label="Animado" icon={<IconVideo size={28} />} onClick={() => onStart(true)}>
        {(time) => <FilmView slides={film} time={time} {...TILE} cover />}
      </Tile>
    </div>
  )
}

// ─── The screenshots ────────────────────────────────────────────────────────

const counted = (n: number) => (n === 0 ? 'Elegir capturas' : n === 1 ? 'Con 1 captura' : `Con ${n} capturas`)

/** Says which screenshots the films are made with, and lets others be chosen. */
function ShotsButton({ shots, onChange, onBrowse }: { shots: SlotMedia[]; onChange: Dispatch<SetStateAction<SlotMedia[]>>; onBrowse: () => void }) {
  const { captures } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const flip = async (capture: Capture) => {
    if (shots.some(({ id }) => id === capture.id)) return onChange((now) => now.filter(({ id }) => id !== capture.id))
    try {
      const shot = await readCapture(capture)
      onChange((now) => [...now.filter(({ id }) => id !== capture.id), shot])
    } catch {
      toast.error('No se ha podido abrir la captura.')
    }
  }
  return (
    <>
      <button ref={ref} type="button" title="Capturas con las que se hacen las plantillas" aria-haspopup="dialog" aria-expanded={open} onClick={captures.length > 0 ? toggle : onBrowse} className={cx('shrink-0 h-9 pl-2 pr-3.5 flex items-center gap-2 rounded-[8px] whitespace-nowrap text-[13px] text-[var(--ink-2)] transition-colors hover:bg-[var(--over)] hover:text-[var(--ink)]', open ? 'bg-[var(--over)]' : 'bg-[var(--panel)]')}>
        {shots.length === 0 ? (
          <IconPlus size={16} className="ml-1" />
        ) : (
          <span className="flex">
            {shots.slice(0, 3).map((shot, i) => (
              <img key={shot.id ?? i} src={shot.thumb ?? shot.image ?? ''} alt="" draggable={false} className="size-6 -ml-2 first:ml-0 rounded-full object-cover object-top shadow-[0_0_0_2px_var(--panel)]" />
            ))}
          </span>
        )}
        {counted(shots.length)}
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="bottom" align="end" width={336} title="Capturas de las plantillas">
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            title="Subir capturas o vídeos"
            aria-label="Subir capturas o vídeos"
            onClick={() => {
              close()
              onBrowse()
            }}
            className="aspect-square grid place-items-center rounded-[10px] bg-[var(--control)] transition-colors hover:bg-[var(--over)]"
          >
            <IconPlus size={20} />
          </button>
          {captures.map((capture) => {
            const place = shots.findIndex(({ id }) => id === capture.id) + 1
            return (
              <button key={capture.id} type="button" title={capture.name} aria-pressed={place > 0} onClick={() => flip(capture)} className={cx('relative aspect-square rounded-[10px] transition-shadow', place > 0 ? 'shadow-[0_0_0_2px_#2f8bff]' : 'hover:shadow-[0_0_0_1px_rgba(240,240,240,0.35)]')}>
                <img src={capture.thumb ?? ''} alt="" draggable={false} className="size-full rounded-[inherit] object-cover object-top" />
                {place > 0 && <span className="absolute right-1 top-1 size-5 grid place-items-center rounded-full bg-[#2f8bff] text-[11px] tabular-nums text-white">{place}</span>}
              </button>
            )
          })}
        </div>
      </Popover>
    </>
  )
}

// ─── The sheet ──────────────────────────────────────────────────────────────

export function NewSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <AnimatePresence>{open && <Sheet onClose={onClose} />}</AnimatePresence>
}

function Sheet({ onClose }: { onClose: () => void }) {
  const { doc, slide, captures, newDoc, readShots } = useStudio()
  const ref = useRef<HTMLDivElement>(null)
  useModal(ref, useIsPresent(), onClose)

  // The films are made with what there is in the mockup in hand or, if there is nothing, with the last thing used.
  const [shots, setShots] = useState(() => shotsOf(doc))
  const [last] = useState(() => (shots.length > 0 ? null : (captures[0] ?? null)))
  useEffect(() => {
    if (!last) return
    let gone = false
    readCapture(last)
      .then((shot) => !gone && setShots((now) => (now.length > 0 ? now : [shot])))
      .catch(() => {})
    return () => {
      gone = true
    }
  }, [last])
  const url = slide.state.windowUrl
  const source = useMemo<FilmSource>(() => ({ shots, url }), [shots, url])

  const start = useCallback(
    (template: FilmTemplate, given: SlotMedia[]) => {
      newDoc(createFilm(template, { shots: given, url }))
      onClose()
    },
    [newDoc, onClose, url],
  )
  /** The film that has been chosen before there was anything to be seen in it. */
  const waiting = useRef<FilmTemplate | null>(null)
  const take = useCallback(
    (files: File[]) =>
      readShots(files, (read) => {
        setShots(read)
        if (waiting.current) start(waiting.current, read)
      }),
    [readShots, start],
  )
  const { input, open: browse } = useFilesPicker(take, { accept: SCREEN_FILES })
  const browseFor = (template: FilmTemplate | null) => {
    waiting.current = template
    browse()
  }

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? [])
      if (files.length === 0) return
      e.preventDefault()
      waiting.current = null
      void take(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [take])

  return (
    <div
      onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        waiting.current = null
        void take(Array.from(e.dataTransfer.files))
      }}
    >
      {input}
      <div aria-hidden className="fixed inset-0 z-[54]" onClick={onClose} />
      <motion.div ref={ref} role="dialog" aria-modal="true" aria-label="Nuevo mockup" tabIndex={-1} className={cx(css.sheet, 'overflow-hidden outline-none')} initial={AWAY} animate={{ x: 0, opacity: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }} exit={AWAY} transition={SLIDE}>
        <div className={cx(css.thinScroll, 'h-full pt-20 pb-6')}>
          <Tiles
            source={source}
            onStart={(animated) => {
              newDoc(setAnimated(createDoc(), animated))
              onClose()
            }}
          />
          {FILM_CATEGORIES.map((category, i) => (
            <section key={category.id}>
              <header className="min-h-[46px] px-5 pt-5 flex items-center justify-between gap-3">
                <h3 className={HEADING}>{category.label}</h3>
                {i === 0 && (
                  <div className="-my-2">
                    <ShotsButton shots={shots} onChange={setShots} onBrowse={() => browseFor(null)} />
                  </div>
                )}
              </header>
              <div className="p-5 flex flex-wrap gap-2.5">
                {FILM_TEMPLATES.filter((template) => template.category === category.id).map((template) => (
                  <FilmCard key={template.id} template={template} source={source} {...CARD} onPick={() => (shots.length > 0 ? start(template, shots) : browseFor(template))} />
                ))}
              </div>
            </section>
          ))}
        </div>
        <header className="absolute inset-x-0 top-0 h-16 grid place-items-center bg-[linear-gradient(#000_60%,transparent)] pointer-events-none">
          <h2 className="text-[17px] font-medium">Nuevo mockup</h2>
          <button type="button" onClick={onClose} title="Cerrar" aria-label="Cerrar" className={cx(css.edge, 'size-9 grid place-items-center rounded-[8px] bg-[var(--control)] pointer-events-auto transition-colors hover:bg-[var(--over)]')} style={{ position: 'absolute', right: 14, top: 14 }}>
            <IconX size={20} />
          </button>
        </header>
      </motion.div>
    </div>
  )
}
