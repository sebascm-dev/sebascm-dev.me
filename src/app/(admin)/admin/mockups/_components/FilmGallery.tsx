'use client'

// The films ready made, as pictures that play them under the pointer.

import { useEffect, useMemo, useState, type FocusEvent, type PointerEvent } from 'react'
import { useReducedMotion } from 'framer-motion'
import { IconVideoFilled } from '@tabler/icons-react'
import { SAMPLES, filmLength, filmSlides, momentAt, poseAt, posterOf, scenesOf, type FilmSource, type FilmTemplate, type Slide } from '@/lib/mockup'
import { InTurn, Preview } from './Preview'

/** For something that comes to life under the pointer, or once the keyboard gets to it. */
export function useLively() {
  const calm = useReducedMotion()
  const [over, setOver] = useState(false)
  /** Ms since then. */
  const [time, setTime] = useState(0)
  const running = over && !calm
  useEffect(() => {
    if (!running) return
    const start = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      // The first frame may carry a time from before it was asked for.
      setTime(Math.max(0, now - start))
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [running])
  const come = () => {
    setTime(0)
    setOver(true)
  }
  const go = () => setOver(false)
  return {
    over,
    /** Null while nothing in it is to move. */
    time: running ? time : null,
    lively: {
      onPointerEnter: (e: PointerEvent) => e.pointerType === 'mouse' && come(),
      onPointerLeave: go,
      onFocus: (e: FocusEvent<HTMLElement>) => e.currentTarget.matches(':focus-visible') && come(),
      onBlur: go,
    },
  }
}

/** A film at some moment of it, or of the times it is played again. */
export function FilmView({ slides, time, ...box }: { slides: Slide[]; time: number; width: number; height: number; cover?: boolean }) {
  const scenes = useMemo(() => scenesOf({ slides }), [slides])
  const { slideId, at } = momentAt(scenes, time % filmLength({ slides }))
  const index = slides.findIndex(({ id }) => id === slideId)
  const pose = useMemo(() => poseAt(slides, index, at), [slides, index, at])
  return <Preview slide={slides[index]} pose={pose} {...box} />
}

/** The slides of a film; without anything to be seen in it, with something made up. */
export const drawFilm = (template: FilmTemplate, source: FilmSource): Slide[] =>
  filmSlides(template, source.shots.length > 0 ? source : { ...source, shots: [SAMPLES[template.holder === 'phone' ? 'phone' : 'window']] })

/** @param after Ms before there is any picture in it. */
export function FilmCard({ template, source, height, after, onPick }: { template: FilmTemplate; source: FilmSource; height: number; after?: number; onPick: () => void }) {
  const slides = useMemo(() => drawFilm(template, source), [template, source])
  const { time, lively } = useLively()
  const [{ state }] = slides
  const size = { width: Math.round((height * state.width) / state.height), height }
  return (
    <button type="button" title={template.label} aria-label={`Plantilla animada: ${template.label}`} onClick={onPick} {...lively} className="relative overflow-hidden rounded-[20px] bg-[var(--control)] transition-transform active:scale-[0.98]" style={size}>
      <InTurn after={after}>
        <FilmView slides={slides} time={time ?? posterOf(template, slides)} {...size} />
      </InTurn>
      <IconVideoFilled aria-hidden size={17} className="absolute left-3 bottom-3 text-white [filter:drop-shadow(0_1px_3px_rgba(0,0,0,0.6))]" />
    </button>
  )
}
