'use client'

// Right column of an animated document while it is about how things move: every
// way of coming, staying or going, on the very mockup and words being edited.
// Each card stands still halfway, and plays while the pointer is on it.

import { memo, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { IconCircleOff, IconZoomIn, IconZoomOut } from '@tabler/icons-react'
import {
  DEFAULT_TRANSITION,
  EMPHASES,
  MOCKUP_MOTIONS,
  TEXT_MOTIONS,
  TRANSITIONS,
  createMockupMotion,
  createTextEmphasis,
  createTextMotion,
  demoAt,
  emphasisDemo,
  getActiveSlide,
  heldClip,
  isFlat,
  lightnessAndChroma,
  passingDemo,
  patchHeldClip,
  poseAt,
  textDemo,
  textPose,
  textReferenceWidth,
  transitionDemo,
  type MockupMotion,
  type MockupState,
  type Passing,
  type Slide,
  type SlideDemo,
  type TextClip,
  type TextDemo,
  type TextDrift,
} from '@/lib/mockup'
import { NamedList } from './cards'
import { useColumns } from './columns'
import { EMPHASIS_ICONS, TRANSITION_ICONS, mockupMotionIcon, textMotionIcon } from './motionIcons'
import { Preview, previewHeight } from './Preview'
import { TextBlock } from './TextView'
import { MoreButton, RING, Segmented, Slider, cx } from './ui'
import type { Phase } from './usePanels'
import { useStudio } from './useStudio'

const TEXT_HEIGHT = 100

// ─── A card ─────────────────────────────────────────────────────────────────

/** Time of a film that goes round while it is wanted, and stays where it tells most the rest of the time. */
function useRound({ length, still }: { length: number; still: number }, on: boolean): number {
  const [time, setTime] = useState<number | null>(null)
  useEffect(() => {
    if (!on || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const start = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      frame = requestAnimationFrame(tick)
      setTime(Math.max(0, now - start) % length)
    })
    return () => {
      cancelAnimationFrame(frame)
      setTime(null)
    }
  }, [on, length])
  return time ?? still
}

/** @param picture What it shows, while it plays and while it does not. */
function MotionCard({ label, icon: Icon, active, height, onPick, picture }: { label: string; icon: ComponentType<{ size?: number }>; active: boolean; height: number; onPick: () => void; picture: (on: boolean) => ReactNode }) {
  const [on, setOn] = useState(false)
  return (
    <button
      type="button"
      title={label}
      aria-pressed={active}
      onClick={onPick}
      onPointerEnter={(e) => e.pointerType !== 'touch' && setOn(true)}
      onPointerLeave={() => setOn(false)}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && setOn(true)}
      onBlur={() => setOn(false)}
      className={cx('relative block w-full overflow-hidden rounded-[8px] bg-[var(--control)] transition-transform active:scale-[0.98]', active && RING)}
      style={{ height }}
    >
      {/* What is in it has an order of its own, and stays under the name. */}
      <span className="absolute inset-0 isolate">{picture(on)}</span>
      <span className={cx('absolute inset-0 grid place-content-center justify-items-center gap-1 bg-black/50 text-[12.5px] leading-5 font-medium text-white transition-opacity duration-150', on && 'opacity-0')}>
        <Icon size={24} />
        {label}
      </span>
    </button>
  )
}

/** What there was before anything was chosen. */
const NoneCard = ({ label, active, onPick }: { label: string; active: boolean; onPick: () => void }) => (
  <button type="button" title={label} aria-label={label} aria-pressed={active} onClick={onPick} className={cx('h-11 w-full grid place-items-center rounded-[8px] bg-[var(--control)] text-[var(--ink-2)] transition-colors hover:bg-[var(--over)] hover:text-[var(--ink)] active:scale-[0.98]', active && RING)}>
    <IconCircleOff size={18} />
  </button>
)

// ─── Mockups and slides ─────────────────────────────────────────────────────

const SlideFilm = memo(function SlideFilm({ demo, on, width, height }: { demo: SlideDemo; on: boolean; width: number; height: number }) {
  const time = useRound(demo, on)
  const { slides } = demo
  const { index, at } = demoAt(demo, time)
  const pose = useMemo(() => poseAt(slides, index, at), [slides, index, at])
  return <Preview slide={slides[index]} pose={pose} width={width} height={height} cover />
})

const PassingCard = memo(function PassingCard({ slide, passing, id, current, onPick }: { slide: Slide; passing: Passing; id: MockupMotion['id']; current: MockupMotion | null; onPick: (motion: MockupMotion) => void }) {
  const preset = MOCKUP_MOTIONS.find((motion) => motion.id === id)!
  const active = current?.id === id
  // The chosen one is as it has been left.
  const motion = useMemo(() => (current?.id === id ? current : createMockupMotion(id, current)), [id, current])
  const demo = useMemo(() => passingDemo(slide, passing, motion), [slide, passing, motion])
  const { inside: width } = useColumns()
  const height = previewHeight(slide.state, width)
  return <MotionCard label={preset[passing]} icon={mockupMotionIcon(id, passing)} active={active} height={height} onPick={() => onPick(motion)} picture={(on) => <SlideFilm demo={demo} on={on} width={width} height={height} />} />
})

function MockupPassings({ passing }: { passing: Passing }) {
  const { slide, animate } = useStudio()
  const shown = useDeferredValue(slide)
  const current = slide.animation[passing]
  const choose = (motion: MockupMotion | null) => animate((s) => (motion === s.animation[passing] ? s : { ...s, animation: { ...s.animation, [passing]: motion } }), { slideId: slide.id, kind: passing })
  return (
    <NamedList title={passing === 'enter' ? 'Animaciones de entrada' : 'Animaciones de salida'}>
      <NoneCard label="Sin animación" active={!current} onPick={() => choose(null)} />
      {MOCKUP_MOTIONS.map(({ id }) => (
        <PassingCard key={id} id={id} slide={shown} passing={passing} current={current} onPick={choose} />
      ))}
    </NamedList>
  )
}

/**
 * Every way for a slide to give way to the next one.
 *
 * @param width Of the cards, in px.
 */
export function TransitionCards({ slide, width }: { slide: Slide; width: number }) {
  const { doc, animate } = useStudio()
  const next = doc.slides[doc.slides.indexOf(slide) + 1]
  const shown = useDeferredValue(slide)
  const following = useDeferredValue(next)
  const { transition } = slide.animation
  const duration = transition?.duration ?? DEFAULT_TRANSITION.duration
  const demos = useMemo(() => (following ? TRANSITIONS.map(({ id }) => transitionDemo(shown, following, { id, duration })) : []), [shown, following, duration])
  const height = previewHeight(shown.state, width)
  const choose = (wanted: typeof transition) => animate((s) => (wanted === s.animation.transition ? s : { ...s, animation: { ...s.animation, transition: wanted } }), { slideId: slide.id, kind: 'transition' })
  return (
    <>
      <NoneCard label="Sin transición" active={!transition} onPick={() => choose(null)} />
      {demos.map((demo, i) => {
        const { id, label } = TRANSITIONS[i]
        return <MotionCard key={id} label={label} icon={TRANSITION_ICONS[id]} active={transition?.id === id} height={height} onPick={() => choose({ id, duration })} picture={(on) => <SlideFilm demo={demo} on={on} width={width} height={height} />} />
      })}
    </>
  )
}

function Transitions() {
  const { doc } = useStudio()
  const { inside: width } = useColumns()
  return (
    <NamedList title="Paso a la siguiente">
      <TransitionCards slide={getActiveSlide(doc)} width={width} />
    </NamedList>
  )
}

// ─── Texts ──────────────────────────────────────────────────────────────────

/** Size of the letters of a card, in px, and how much smaller those of a small line can be. */
const LETTERS = 20
const SMALLEST = 0.8
/** Under this lightness a colour is lost on a card. */
const DARK = 0.5

const legible = (fill: string) => (isFlat(fill) && lightnessAndChroma(fill).lightness < DARK ? '#f0f0f0' : fill)

/** The words in hand alone, with lines of about the same size. */
function onCard(state: MockupState, width: number): MockupState {
  const largest = Math.max(...state.texts.map(({ size }) => size))
  const unit = textReferenceWidth(width, TEXT_HEIGHT) / 100
  return {
    ...state,
    width,
    height: TEXT_HEIGHT,
    textPosition: 'top',
    textAlign: 'center',
    textWidth: null,
    textSize: 50,
    textGap: 5,
    texts: state.texts.map((item) => ({ ...item, fill: legible(item.fill), size: (LETTERS * Math.max(SMALLEST, item.size / largest)) / unit })),
  }
}

const TextFilm = memo(function TextFilm({ demo, state, palette, on }: { demo: TextDemo; state: MockupState; palette: string[]; on: boolean }) {
  const time = useRound(demo, on)
  const { clip } = demo
  const pose = useMemo(() => textPose(clip, time), [clip, time])
  const box = useRef<HTMLSpanElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const node = box.current
    if (node) setScale(Math.min(1, (state.height - 10) / node.offsetHeight, (state.width - 16) / node.offsetWidth))
  }, [state])
  return (
    <span aria-hidden className="grid h-full place-items-center pointer-events-none">
      <span ref={box} className="flex flex-col w-max" style={{ transform: scale < 1 ? `scale(${scale})` : undefined }}>
        <TextBlock state={state} width={state.width} palette={palette} paintWidth={state.width} pose={pose} />
      </span>
    </span>
  )
})

/** Changes the text in hand and plays the part of it that the cards are about. */
function useHeld(phase: Phase) {
  const { slide, animate } = useStudio()
  const clip = heldClip(slide)
  const change = (patch: Partial<TextClip>, kind?: string, wait?: number) => clip && animate((s) => patchHeldClip(s, patch), { slideId: slide.id, kind: 'text', id: clip.id }, { part: phase, kind, wait })
  return { clip, change }
}

/** The words as the cards show them. */
function useWords() {
  const { state, palette } = useStudio()
  const { inside: width } = useColumns()
  const { texts } = state
  const words = useMemo(() => ({ state, texts }), [state, texts])
  const deferred = useDeferredValue(words)
  return { palette, state: useMemo(() => onCard(deferred.state, width), [deferred, width]) }
}

const SCALES = [
  { id: 0, label: 'Quieto' },
  { id: 1, label: <IconZoomIn size={17} />, title: 'Acercar' },
  { id: -1, label: <IconZoomOut size={17} />, title: 'Alejar' },
]
const WAYS: { id: string; x: number; y: number; label: string; title: string }[] = [
  { id: '0,0', x: 0, y: 0, label: '·', title: 'Sin desplazarse' },
  { id: '-1,0', x: -1, y: 0, label: '←', title: 'Hacia la izquierda' },
  { id: '1,0', x: 1, y: 0, label: '→', title: 'Hacia la derecha' },
  { id: '0,-1', x: 0, y: -1, label: '↑', title: 'Hacia arriba' },
  { id: '0,1', x: 0, y: 1, label: '↓', title: 'Hacia abajo' },
]

/** What the whole text drifts, slowly, while it is there. */
function DriftButton({ drift, onChange }: { drift: TextDrift; onChange: (patch: Partial<TextDrift>, wait?: number) => void }) {
  const still = drift.scale === 0 && drift.x === 0 && drift.y === 0
  return (
    <MoreButton plain side="left" title="Deriva del texto" width={212}>
      <p className="px-1 text-[12px] leading-4 text-[var(--ink-2)]">Deriva: se mueve poco a poco mientras está a la vista.</p>
      <Segmented label="Tamaño" options={SCALES} value={Math.sign(drift.scale)} onChange={(scale) => onChange({ scale })} />
      <Segmented label="Hacia dónde" options={WAYS} value={`${drift.x},${drift.y}`} onChange={(id) => onChange(WAYS.filter((way) => way.id === id).map(({ x, y }) => ({ x, y }))[0])} />
      <Slider label="Intensidad" min={5} max={100} value={drift.amount} reset={25} format={(v) => `${v} %`} disabled={still} onChange={(amount) => onChange({ amount }, 350)} />
    </MoreButton>
  )
}

function TextPassings({ passing }: { passing: Passing }) {
  const { clip, change } = useHeld(passing)
  const { state, palette } = useWords()
  const current = clip?.[passing] ?? null
  const cards = useMemo(
    () =>
      TEXT_MOTIONS.map((preset) => {
        const motion = current?.id === preset.id ? current : createTextMotion(preset.id, { from: current, leaving: passing === 'exit' })
        return { preset, motion, demo: textDemo(passing, motion) }
      }),
    [current, passing],
  )
  if (!clip) return null
  const { drift, mirror } = clip
  return (
    <NamedList title={passing === 'enter' ? 'Animaciones de entrada' : 'Animaciones de salida'} note={passing === 'exit' && mirror ? 'Igual que la entrada' : undefined} action={<DriftButton drift={drift} onChange={(patch, wait) => change({ drift: { ...drift, ...patch } }, 'drift', wait)} />}>
      <NoneCard label="Sin animación" active={!current} onPick={() => change({ [passing]: null })} />
      {cards.map(({ preset, motion, demo }) => (
        <MotionCard key={preset.id} label={preset[passing]} icon={textMotionIcon(preset.id, passing)} active={current?.id === preset.id} height={TEXT_HEIGHT} onPick={() => change({ [passing]: motion })} picture={(on) => <TextFilm demo={demo} state={state} palette={palette} on={on} />} />
      ))}
    </NamedList>
  )
}

function Emphases() {
  const { clip, change } = useHeld('middle')
  const { state, palette } = useWords()
  const current = clip?.emphasis ?? null
  const cards = useMemo(
    () =>
      EMPHASES.map(({ id, label }) => {
        const emphasis = current?.id === id ? current : createTextEmphasis(id, current)
        return { id, label, emphasis, demo: emphasisDemo(emphasis) }
      }),
    [current],
  )
  return (
    <NamedList title="Énfasis">
      <NoneCard label="Sin énfasis" active={!current} onPick={() => change({ emphasis: null })} />
      {cards.map(({ id, label, emphasis, demo }) => (
        <MotionCard key={id} label={label} icon={EMPHASIS_ICONS[id]} active={current?.id === id} height={TEXT_HEIGHT} onPick={() => change({ emphasis })} picture={(on) => <TextFilm demo={demo} state={state} palette={palette} on={on} />} />
      ))}
    </NamedList>
  )
}

// ─── The column ─────────────────────────────────────────────────────────────

export function MotionColumn() {
  const { tab, phase } = useStudio()
  if (tab === 'slide') return <Transitions />
  if (tab === 'mockup') return phase === 'middle' ? null : <MockupPassings key={phase} passing={phase} />
  return phase === 'middle' ? <Emphases /> : <TextPassings key={phase} passing={phase} />
}
