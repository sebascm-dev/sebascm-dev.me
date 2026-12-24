'use client'

// The window in which a film becomes a file. It shows each picture as it is
// drawn, for the browser draws nothing that is not in sight, and at the end
// what has come out of it.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useIsPresent } from 'framer-motion'
import { IconCircleArrowDown } from '@tabler/icons-react'
import { clockTime, exportFileName, filmLength, filmSize, findFilmFormat, formatResolution, leftName, sizeName } from '@/lib/mockup'
import { toast } from '@/lib/toast'
import { NoCodec } from './export/encoder'
import type { FilmFile, FilmOrder } from './export/makeFilm'
import { NO_PHOTO, PhotoUnavailable } from './renderSlide'
import { saveBlob } from './saveBlob'
import css from './studio.module.css'
import { Dialog, cx } from './ui'

const whyNot = (error: unknown): string =>
  error instanceof PhotoUnavailable ? NO_PHOTO : error instanceof NoCodec ? 'Este navegador no sabe crear un vídeo así. Prueba con menos resolución, con un GIF o en Chrome.' : 'No se ha podido crear el vídeo.'

/** Until the signal, the screen stays on and leaving the page takes a second thought. */
function stayHere(signal: AbortSignal) {
  const keepOn = async () => {
    if (document.hidden) return
    const lock = await navigator.wakeLock?.request('screen').catch(() => null)
    if (signal.aborted) lock?.release()
    else signal.addEventListener('abort', () => lock?.release())
  }
  void keepOn()
  // Each time the page goes out of sight, the screen is let go of.
  document.addEventListener('visibilitychange', keepOn, { signal })
  window.addEventListener('beforeunload', (event) => event.preventDefault(), { signal })
}

type Progress = { done: number; /** Ms, once they can be known. */ left: number | null }

/** Ms between two looks at how it goes, and those that go by before saying how long it will take. */
const LOOK_EVERY = 200
const HASTE = 1_200

/** Follows how it goes, not as often as there is something new. */
function createWatch(tell: (progress: Progress) => void) {
  let first: { at: number; done: number } | null = null
  let told = 0
  return (done: number) => {
    const now = performance.now()
    first ??= { at: now, done }
    if (done < 1 && now - told < LOOK_EVERY) return
    told = now
    const passed = now - first.at
    tell({ done, left: passed < HASTE ? null : (passed * (1 - done)) / (done - first.done) })
  }
}

/** The file that has just been made, to be seen. */
function Showing({ file, moves }: { file: Blob; /** A GIF, that moves on its own. */ moves: boolean }) {
  const show = useCallback(
    (element: HTMLVideoElement | HTMLImageElement | null) => {
      if (!element) return
      const url = URL.createObjectURL(file)
      element.src = url
      return () => URL.revokeObjectURL(url)
    },
    [file],
  )
  // eslint-disable-next-line @next/next/no-img-element
  return moves ? <img ref={show} alt="El GIF exportado" className="block w-full" /> : <video ref={show} controls loop playsInline aria-label="El vídeo exportado" className="block w-full" />
}

const BUTTON = 'h-10 min-w-32 px-5 flex items-center justify-center gap-2 rounded-full text-[15px] font-medium transition active:scale-[0.98]'

function Making({ order, onClose }: { order: FilmOrder; onClose: () => void }) {
  const { doc, format, side, rate, bare, slideId } = order
  const host = useRef<HTMLDivElement>(null)
  /** False from the moment in which the window starts to go. */
  const present = useIsPresent()
  const [{ done, left }, setProgress] = useState<Progress>({ done: 0, left: null })
  const [made, setMade] = useState<(FilmFile & { name: string }) | null>(null)

  useEffect(() => {
    if (!present || !host.current) return
    const element = host.current
    const controller = new AbortController()
    const { signal } = controller
    stayHere(signal)
    const watch = createWatch(setProgress)
    // Loaded on demand: nobody pays for it until the first film.
    import('./export/makeFilm')
      .then(({ makeFilm }) => makeFilm(order, { host: element, signal, progress: (part) => signal.aborted || watch(part) }))
      .then(
        (film) => {
          if (signal.aborted) return
          const name = exportFileName(new Date(), format)
          saveBlob(film.file, name)
          setMade({ ...film, name })
        },
        (error) => {
          if (signal.aborted) return
          console.error('Film export failed', error)
          toast.error(whyNot(error))
          onClose()
        },
      )
      .finally(() => controller.abort())
    return () => controller.abort()
  }, [order, format, present, onClose])

  const slides = doc.slides.filter(({ id }) => slideId === null || id === slideId)
  const size = filmSize(slides[0].state, side)
  const through = bare || slides.some(({ state }) => state.backgroundId === 'transparent')
  const percent = Math.floor(done * 100)
  return (
    <div className="grid justify-items-center gap-4">
      <div className={cx('overflow-hidden rounded-[12px] bg-[var(--control)]', through && css.checker)} style={{ aspectRatio: `${size.width} / ${size.height}`, width: `min(100%, ${(size.width / size.height).toFixed(4)} * 50vh)` }}>
        {made ? <Showing file={made.file} moves={format === 'gif'} /> : <div ref={host} />}
      </div>
      {/* As tall with one thing as with the other, for the window not to jump at the end. */}
      <div className="w-full min-h-[136px] grid content-center justify-items-center gap-4">
        {made ? (
          <>
            <div role="status" className="grid gap-1 text-center text-[13px] leading-[18px]">
              <p>Descargado como {made.name}</p>
              <p className="tabular-nums text-[var(--ink-2)]">{[findFilmFormat(format).label, formatResolution(size), `${rate} fps`, clockTime(filmLength({ slides })), sizeName(made.file.size)].join(' · ')}</p>
              {made.muted && <p className="text-[var(--ink-2)]">Va sin sonido: este navegador no sabe guardarlo en este formato.</p>}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => saveBlob(made.file, made.name)} className={cx(BUTTON, 'bg-white/[0.08] hover:bg-white/[0.14]')}>
                <IconCircleArrowDown size={18} />
                Descargar otra vez
              </button>
              <button type="button" onClick={onClose} className={cx(BUTTON, 'bg-[#f0f0f0] text-black hover:bg-white')}>
                Listo
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="w-full grid gap-2">
              <div role="progressbar" aria-label="Exportación" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-[var(--control)]">
                <div className="h-full rounded-full bg-[#f0f0f0]" style={{ width: `${done * 100}%` }} />
              </div>
              <div className="flex justify-between text-[13px] leading-[18px] tabular-nums">
                <span>{percent} %</span>
                <span className="text-[var(--ink-2)]">{done === 0 ? 'Preparando…' : done === 1 ? 'Terminando el archivo…' : left !== null && leftName(left)}</span>
              </div>
            </div>
            <p className="max-w-[380px] text-center text-[12px] leading-4 text-[var(--ink-3)]">Deja esta ventana a la vista: si la tapas o cambias de pestaña, se detiene hasta que vuelvas.</p>
            <button type="button" onClick={onClose} className={cx(BUTTON, 'bg-white/[0.08] hover:bg-white/[0.14]')}>
              Cancelar
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/** @param onClose Also what gives up on the film, if it is not ready. */
export function FilmDialog({ order, onClose }: { order: FilmOrder | null; onClose: () => void }) {
  return (
    <Dialog compact open={order !== null} onClose={onClose} title={order?.format === 'gif' ? 'Exportar GIF' : 'Exportar vídeo'} width={560}>
      {order && <Making order={order} onClose={onClose} />}
    </Dialog>
  )
}
