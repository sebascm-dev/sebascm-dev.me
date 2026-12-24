'use client'

// The slides alone on a black screen, to judge the result: one after the other
// or, once they are animated, as the film they make.

import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { IconChevronLeft, IconChevronRight, IconPlayerPauseFilled, IconPlayerPlayFilled, IconX } from '@tabler/icons-react'
import { clockTime, filmLength, momentAt, scenesOf, timeOf } from '@/lib/mockup'
import css from './studio.module.css'
import { FilmCanvas } from './LiveCanvas'
import { MockupCanvas } from './MockupCanvas'
import { EASE } from './motion'
import { useClock, useClockHandle } from './player'
import { useFittedWidth } from './Stage'
import { useTogglePlay } from './Transport'
import { cx } from './ui'
import { useStudio } from './useStudio'

const BUTTON = 'size-10 grid place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-25'

function Pages() {
  const { doc, slide, goToSlide } = useStudio()
  const index = doc.slides.findIndex((s) => s.id === slide.id)
  return (
    <>
      <button type="button" className={BUTTON} aria-label="Diapositiva anterior" disabled={index === 0} onClick={() => goToSlide(doc.slides[index - 1].id)}>
        <IconChevronLeft size={18} />
      </button>
      {index + 1} / {doc.slides.length}
      <button type="button" className={BUTTON} aria-label="Diapositiva siguiente" disabled={index === doc.slides.length - 1} onClick={() => goToSlide(doc.slides[index + 1].id)}>
        <IconChevronRight size={18} />
      </button>
    </>
  )
}

function Progress() {
  const { doc, seek } = useStudio()
  const toggle = useTogglePlay()
  const playing = useClock((state) => state.playing)
  const scenes = useMemo(() => scenesOf(doc), [doc])
  const time = useClock(({ moment }) => timeOf(scenes, moment))
  const total = filmLength(doc)
  return (
    <>
      <button type="button" className={BUTTON} aria-label={playing ? 'Parar' : 'Reproducir'} onClick={toggle}>
        {playing ? <IconPlayerPauseFilled size={18} /> : <IconPlayerPlayFilled size={18} />}
      </button>
      <span className="min-w-9 text-right">{clockTime(time)}</span>
      <span className={cx(css.slider, 'relative block h-5 w-[min(420px,40vw)] rounded-full')}>
        <span aria-hidden className="absolute inset-x-0 top-2 h-1 overflow-hidden rounded-full bg-white/15">
          <span className="absolute inset-y-0 left-0 rounded-full bg-[#f0f0f0]" style={{ width: `${(100 * time) / total}%` }} />
        </span>
        <input type="range" className={css.range} min={0} max={total - 1} value={Math.round(time)} aria-label="Momento" aria-valuetext={clockTime(time)} onChange={(e) => seek(momentAt(scenes, Number(e.target.value)))} />
      </span>
      <span className="min-w-9 text-white/50">{clockTime(total)}</span>
    </>
  )
}

export function Presentation({ onClose }: { onClose: () => void }) {
  const { doc, slide, pause } = useStudio()
  const clock = useClockHandle()
  const { ref, width } = useFittedWidth(slide.state.width / slide.state.height)
  const { animated } = doc

  // It is watched from the beginning, and left where it was stopped.
  const [opening] = useState(() => ({ slideId: doc.slides[0].id, at: 0 }))
  useEffect(() => {
    if (!animated) return
    clock.seek(opening)
    clock.play()
    return pause
  }, [clock, animated, opening, pause])

  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Vista previa" className="fixed inset-0 z-[80] flex flex-col bg-black" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={EASE}>
      <div ref={ref} className="flex-1 min-h-0 m-6 mb-3 grid place-items-center" onClick={onClose}>
        {width > 0 && (
          <div className="rounded-[10px] overflow-hidden" onClick={(e) => e.stopPropagation()}>
            {animated ? <FilmCanvas width={width} /> : <MockupCanvas slide={slide} width={width} empty="blank" />}
          </div>
        )}
      </div>
      <div className="shrink-0 pb-5 flex items-center justify-center gap-3 text-[13px] tabular-nums">
        {animated ? <Progress /> : <Pages />}
        <button type="button" className={BUTTON} aria-label="Cerrar la vista previa" onClick={onClose}>
          <IconX size={18} />
        </button>
      </div>
    </motion.div>
  )
}
