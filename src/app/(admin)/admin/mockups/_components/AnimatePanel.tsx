'use client'

// Left column of an animated document while it is about how things move: how the
// mockup and the texts come, what they do meanwhile and how they go, and how a
// slide gives way to the next one.

import type { CSSProperties, ReactNode } from 'react'
import { IconAperture, IconArrowAutofitWidth, IconArrowsShuffle, IconArrowLeft, IconArrowRight, IconArrowsHorizontal, IconBrush, IconChevronLeft, IconChevronRight, IconCircleOff, IconKeyframes, IconStack2 } from '@tabler/icons-react'
import {
  CURVES,
  DEFAULT_TRANSITION,
  TEXT_ORDERS,
  TEXT_UNITS,
  TIMES,
  changeClip,
  createMockupMotion,
  createTextEmphasis,
  createTextMotion,
  curvePath,
  findEmphasis,
  getActiveSlide,
  heldClip,
  isOpening,
  isSound,
  patchHeldClip,
  rampOf,
  roomForMove,
  roomToPass,
  secondsName,
  standAt,
  stopOf,
  stopsOf,
  withStand,
  type CurveId,
  type MockupMotion,
  type MockupState,
  type Move,
  type MoveEnd,
  type Passing,
  type Slide,
  type TextClip,
  type TextEmphasis,
  type TextMotion,
  type TextOrder,
  type TextUnit,
  type Turns,
} from '@/lib/mockup'
import { toast } from '@/lib/toast'
import css from './studio.module.css'
import { addMove } from './gestures'
import { IconEffect, IconNote } from './icons'
import { MockupPanel } from './MockupPanel'
import { EMPHASIS_ICONS, mockupMotionIcon, textMotionIcon } from './motionIcons'
import { useClockHandle } from './player'
import { TextPanel } from './TextPanel'
import { Divider, HideDelete, MoreButton, Section, Segmented, Slider, Tile, Toggle, Vacant, Veiled, cx } from './ui'
import { useClips } from './useClips'
import type { Phase } from './usePanels'
import { useStudio } from './useStudio'

/** Ms without a change after which what is being adjusted is played. */
const SETTLED = 350
const percent = (value: number) => `${Math.round(value)} %`

const StopButton = ({ label, icon: Icon, disabled, onClick }: { label: string; icon: typeof IconChevronLeft; disabled: boolean; onClick: () => void }) => (
  <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className="h-7 shrink-0 grid place-items-center overflow-hidden rounded-[6px] text-[var(--ink-2)] enabled:hover:bg-[var(--active)] enabled:hover:text-[var(--ink)] disabled:text-white/20">
    <Icon size={17} />
  </button>
)

/** As many places as are told with a dot each; any more, with a number. */
const DOTS = 6

/** Every place the camera is taken to, to go from one to the next. Out of the way until it is pointed at. */
function Stops() {
  const { slide, move, end, pick, seek } = useStudio()
  const stops = stopsOf(slide.animation)
  if (stops.length < 2) return null
  const now = stops.findIndex((stop) => stop.move.id === move?.id && stop.end === end)
  const go = (index: number) => {
    const { move, end } = stops[index]
    pick({ slideId: slide.id, kind: 'move', id: move.id }, false, end)
    seek({ slideId: slide.id, at: stopOf(move, end) })
  }
  return (
    <div role="group" aria-label="Recorrido de la cámara" className={css.stops} style={{ '--dots': Math.min(DOTS, stops.length) } as CSSProperties}>
      <StopButton label="Movimiento anterior" icon={IconChevronLeft} disabled={now < 1} onClick={() => go(now - 1)} />
      <span className="flex-1 flex items-center justify-center gap-[5px] text-[12.5px] leading-none tabular-nums text-[var(--ink-2)]">
        {stops.length > DOTS ? `${now + 1} / ${stops.length}` : stops.map(({ move, end }, i) => <span key={`${move.id}-${end}`} className={cx('size-[5px] rounded-full transition-colors', i === now ? 'bg-[#f0f0f0]' : 'bg-white/25')} />)}
      </span>
      <StopButton label="Movimiento siguiente" icon={IconChevronRight} disabled={now === stops.length - 1} onClick={() => go(now + 1)} />
    </div>
  )
}

/** Whether the panels are about how things look or about how they move; and, of what is heard, about which of it. */
export function ModeSwitch() {
  const { doc, state, picks, tab, mode, phase, track, setTab, openMotion, openSounds } = useStudio()
  if (!doc.animated || picks.length > 1 || (tab === 'text' && state.texts.length === 0)) return null
  const name = (icon: ReactNode, label: string) => (
    <span className="flex items-center gap-1.5">
      {icon}
      {label}
    </span>
  )
  const look = { round: true, bright: true, label: 'Qué ajustas', className: 'shadow-[0_8px_18px_rgba(0,0,0,0.55)] max-[980px]:shadow-none' }
  return (
    <div className="absolute inset-x-3 bottom-3 z-10 grid grid-cols-1 gap-2 max-[980px]:static max-[980px]:mx-1.5">
      {tab === 'mockup' && mode === 'animate' && phase === 'middle' && <Stops />}
      {tab === 'sound' ? (
        <Segmented
          key="sound"
          {...look}
          options={[
            { id: 'music', label: name(<IconNote size={17} />, 'Música') },
            { id: 'effect', label: name(<IconEffect size={17} />, 'Efectos') },
          ]}
          value={track}
          onChange={(kind) => openSounds(kind)}
        />
      ) : (
        <Segmented
          key="seen"
          {...look}
          options={[
            { id: 'style', label: name(<IconBrush size={17} />, 'Estilo') },
            { id: 'animate', label: name(<IconKeyframes size={17} />, 'Animar') },
          ]}
          value={mode}
          onChange={(next) => (next === 'style' ? setTab(tab, next) : openMotion(tab, phase))}
        />
      )}
    </div>
  )
}

// ─── Pieces ─────────────────────────────────────────────────────────────────

/** Coming, being there and going: what there is of each, and which one the settings are about. */
function Phases({ options }: { options: Record<Phase, { label: string; picture: ReactNode }> }) {
  const { tab, phase, openMotion } = useStudio()
  if (tab === 'sound') return null
  return (
    <div role="radiogroup" aria-label="Momento" className="mb-[5px] grid grid-cols-3">
      {(['enter', 'middle', 'exit'] as const).map((id) => {
        const { label, picture } = options[id]
        const active = phase === id
        return (
          <button key={id} type="button" role="radio" aria-checked={active} onClick={() => openMotion(tab, id)} className="group grid justify-items-center gap-[5px] rounded-[10px] text-[11px] leading-[14px]">
            <span className={cx('h-9 w-full max-w-[66px] grid place-items-center rounded-[8px] text-[13px] tabular-nums transition-colors', active ? 'bg-[var(--active)]' : 'text-[var(--ink-2)] group-hover:bg-[var(--over)] group-hover:text-[var(--ink)]')}>{picture}</span>
            {label}
          </button>
        )
      })}
    </div>
  )
}

const NONE = <IconCircleOff size={18} />

/** Settings of something that is not there: in sight, but there is nothing to set. */
const Dimmed = ({ on, children }: { on: boolean; children: ReactNode }) => (
  <div inert={on || undefined} className={cx('grid grid-cols-1 gap-2 transition-opacity', on && 'opacity-35')}>
    {children}
  </div>
)

/** A length of time, up to as much as there is room for. */
function Lasting({ label = 'Duración', value, max, reset, disabled, onChange }: { label?: string; value: number; max: number; reset?: number; disabled?: boolean; onChange: (value: number) => void }) {
  const { min } = TIMES.motion
  return <Slider label={label} min={min} max={Math.max(min + 50, Math.floor(max / 50) * 50)} step={50} value={Math.min(value, max)} reset={reset} format={secondsName} disabled={disabled} onChange={onChange} />
}

const CurveOption = ({ id, label }: { id: CurveId; label: string }) => (
  <span className="grid justify-items-center gap-1">
    <svg viewBox="-3 -4 26 22" width="26" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={curvePath(id, { width: 20, height: 16 })} />
    </svg>
    <span className="text-[11px] font-normal">{label}</span>
  </span>
)

const Curves = ({ value, onChange }: { value: CurveId | null; onChange: (curve: CurveId) => void }) => (
  <Segmented label="Cómo se acelera" height={56} options={CURVES.map(({ id, label }) => ({ id: id as CurveId | null, label: <CurveOption id={id} label={label} />, title: label }))} value={value} onChange={(id) => id && onChange(id)} />
)

/** Whether the devices of a composition go together. */
function TurnsSettings({ value: { by, stagger }, onChange }: { value: Turns; onChange: (patch: Partial<Turns>, wait?: number) => void }) {
  return (
    <Section title="Dispositivos">
      <Segmented
        label="Cómo se mueven los dispositivos"
        options={[
          { id: 'all', label: 'A la vez' },
          { id: 'device', label: 'Por turnos' },
        ]}
        value={by}
        onChange={(by) => onChange({ by })}
      />
      {by === 'device' && <Slider label="Desfase" min={0} max={100} value={stagger} reset={30} format={percent} onChange={(stagger) => onChange({ stagger }, SETTLED)} />}
    </Section>
  )
}

// ─── The mockup ─────────────────────────────────────────────────────────────

/** How the mockup comes, or how it goes. */
function MockupPassing({ passing }: { passing: Passing }) {
  const { slide, state, animate } = useStudio()
  const { animation, id: slideId } = slide
  const motion = animation[passing]
  const shown = motion ?? createMockupMotion('fade')
  const change = (patch: Partial<MockupMotion>, wait = 0) =>
    animate(
      (s) => {
        const own = s.animation[passing]
        return own ? { ...s, animation: { ...s.animation, [passing]: { ...own, ...patch } } } : s
      },
      { slideId, kind: passing },
      { kind: Object.keys(patch).join(), wait },
    )
  return (
    <>
      <Section title="Tiempo">
        <Dimmed on={!motion}>
          <Lasting value={shown.duration} max={roomToPass(animation.duration)} reset={createMockupMotion('fade').duration} onChange={(duration) => change({ duration }, SETTLED)} />
          <Curves value={motion?.curve ?? null} onChange={(curve) => change({ curve })} />
        </Dimmed>
      </Section>
      {motion && state.count > 1 && <TurnsSettings value={motion} onChange={change} />}
    </>
  )
}

/** Where the camera goes for a while: what it takes, and how. With the one that opens a slide, also where from. */
function MoveSettings({ move, end }: { move: Move; end: MoveEnd }) {
  const { slide, state, animate, pick, seek } = useStudio()
  const clips = useClips()
  const picked = { slideId: slide.id, kind: 'move', id: move.id } as const
  const alter = (change: (own: Move, base: MockupState) => Move, kind: string, wait = 0) => animate((s) => ({ ...s, animation: { ...s.animation, moves: changeClip(s.animation.moves, move.id, (own) => change(own, s.state)) } }), picked, { part: end, kind, wait })
  const change = (patch: Partial<Move>, wait = 0) => alter((own) => ({ ...own, ...patch }), Object.keys(patch).join(), wait)
  const { portrait } = standAt(state, move, end)
  const effects = (
    <Section title="Efectos">
      <Tile label="Retrato" title="Desenfocar lo que rodea al mockup" height={40} active={portrait} onClick={() => alter((own, base) => withStand(base, own, end, { portrait: !portrait }), `${end}:portrait`)}>
        <span className="absolute inset-0 grid place-items-center text-[var(--ink-2)]">
          <IconAperture size={19} />
        </span>
      </Tile>
    </Section>
  )
  const ends = isOpening(move) && (
    <Segmented
      label="Qué extremo ajustas"
      options={[
        { id: 'start', label: 'Inicio', title: 'Desde dónde sale la cámara' },
        { id: 'end', label: 'Final', title: 'Adónde llega la cámara' },
      ]}
      value={end}
      onChange={(next) => {
        pick(picked, false, next)
        seek({ slideId: slide.id, at: stopOf(move, next) })
      }}
    />
  )
  if (end === 'start') {
    return (
      <Veiled on={move.hidden} title="El movimiento está oculto" onShow={clips.toggle}>
        <div className="grid grid-cols-1 gap-5">
          {ends}
          {effects}
        </div>
      </Veiled>
    )
  }
  return (
    <Veiled on={move.hidden} title="El movimiento está oculto" onShow={clips.toggle}>
      <div className="grid grid-cols-1 gap-5">
        {ends}
        <Section title="Tiempo">
          <div className="grid grid-cols-[minmax(0,1fr)_34px] gap-1.5">
            <Lasting value={rampOf(move)} max={Math.min(TIMES.motion.max, move.end - move.start)} reset={1_000} onChange={(ramp) => change({ ramp, fitted: false }, SETTLED)} />
            <button
              type="button"
              title="Que dure lo mismo que su bloque"
              aria-label="Que dure lo mismo que su bloque"
              aria-pressed={move.fitted}
              onClick={() => change({ fitted: !move.fitted })}
              className={cx('h-[34px] grid place-items-center rounded-[8px] transition-colors active:scale-95', move.fitted ? 'bg-[#f0f0f0] text-black' : 'bg-[var(--control)] text-[var(--ink-2)] hover:bg-[var(--over)] hover:text-[var(--ink)]')}
            >
              <IconArrowAutofitWidth size={18} />
            </button>
          </div>
          <Curves value={move.curve} onChange={(curve) => change({ curve })} />
        </Section>
        {state.count > 1 && <TurnsSettings value={move} onChange={change} />}
        {effects}
        <Divider />
        <HideDelete onHide={clips.toggle} onDelete={clips.remove} />
      </div>
    </Veiled>
  )
}

function MockupMoving() {
  const studio = useStudio()
  const { slide, phase, move, end } = studio
  const { enter, exit, moves } = slide.animation
  const clock = useClockHandle()
  const pictureOf = (passing: Passing, motion: MockupMotion | null) => {
    if (!motion) return NONE
    const Icon = mockupMotionIcon(motion.id, passing)
    return <Icon size={18} />
  }
  const add = () => {
    const room = roomForMove(slide.animation, clock.get().moment.at)
    if (room) addMove(studio, slide, room)
    else toast.error('No queda sitio en la pista.')
  }
  return (
    <>
      <Phases
        options={{
          enter: { label: 'Entrada', picture: pictureOf('enter', enter) },
          middle: { label: 'Movimientos', picture: moves.length || NONE },
          exit: { label: 'Salida', picture: pictureOf('exit', exit) },
        }}
      />
      {phase !== 'middle' ? (
        <MockupPassing passing={phase} />
      ) : move ? (
        <MoveSettings move={move} end={end} />
      ) : (
        <Vacant icon={<IconKeyframes size={32} />} color="var(--mockup)" title="Animación" hint={moves.length > 0 ? 'Elige un movimiento en la línea de tiempo, o añade otro' : 'Acerca, inclina y desplaza'} onAdd={add} />
      )}
    </>
  )
}

// ─── The text ───────────────────────────────────────────────────────────────

/** What goes at a time, over the picture of its tile: the first piece is there and the rest are on their way. */
const UNIT_PICTURES: Record<TextUnit, ReactNode> = {
  letter: (
    <span className="text-[14px] font-semibold tracking-[0.5px]">
      A<span className="opacity-60">B</span>
      <span className="opacity-35">C</span>
      <span className="opacity-20">D</span>
    </span>
  ),
  word: (
    <span className="text-[11px] font-semibold whitespace-nowrap">
      El <span className="opacity-60">veloz</span> <span className="opacity-30">zorro</span>
    </span>
  ),
  line: (
    <span className="grid text-[10px] leading-[13px] font-semibold whitespace-nowrap">
      <span>El veloz zorro</span>
      <span className="opacity-35">salta la valla</span>
    </span>
  ),
  block: (
    <span className="grid text-[10px] leading-[13px] font-semibold whitespace-nowrap opacity-70">
      <span>El veloz zorro</span>
      <span>salta la valla</span>
    </span>
  ),
}

const ORDER_ICONS: Record<TextOrder, ReactNode> = {
  forward: <IconArrowRight size={17} />,
  backward: <IconArrowLeft size={17} />,
  center: <IconArrowsHorizontal size={17} />,
  random: <IconArrowsShuffle size={17} />,
}

/** What moves at a time. */
function Units({ value, onChange, disabled, action }: { value: TextUnit | null; onChange: (unit: TextUnit) => void; disabled: boolean; action?: ReactNode }) {
  return (
    <Section title="Animar por" action={action}>
      <Dimmed on={disabled}>
        <div className="grid grid-cols-2 gap-x-2 gap-y-[7px]">
          {TEXT_UNITS.map(({ id, label }) => (
            <Tile key={id} label={label} height={40} active={value === id} onClick={() => onChange(id)}>
              <span aria-hidden className="absolute inset-0 grid place-items-center">
                {UNIT_PICTURES[id]}
              </span>
            </Tile>
          ))}
        </div>
      </Dimmed>
    </Section>
  )
}

/** How the words in hand come, or how they go. */
function TextPassing({ clip, passing, change }: { clip: TextClip; passing: Passing; change: ClipChange }) {
  const motion = clip[passing]
  const shown = motion ?? createTextMotion('fade')
  // It goes as it came: there is nothing to say about it here.
  const settled = passing === 'exit' && clip.mirror
  const set = (patch: Partial<TextMotion>, wait = 0) => change((own) => (own[passing] ? { [passing]: { ...own[passing], ...patch } } : {}), Object.keys(patch).join(), wait)
  return (
    <>
      <Toggle label="Igualar entrada y salida" checked={clip.mirror} onChange={(mirror) => change(() => ({ mirror }), 'mirror')} />
      <Section title="Tiempo">
        <Dimmed on={!motion || settled}>
          <Lasting value={shown.duration} max={roomToPass(clip.end - clip.start)} reset={1_000} onChange={(duration) => set({ duration }, SETTLED)} />
        </Dimmed>
      </Section>
      <Units
        value={motion?.unit ?? null}
        disabled={!motion || settled}
        onChange={(unit) => set({ unit })}
        action={
          motion &&
          !settled && (
            <MoreButton plain title="Orden">
              <Segmented label="Quién va primero" options={TEXT_ORDERS.map(({ id, label }) => ({ id, label: ORDER_ICONS[id], title: label }))} value={motion.order} onChange={(order) => set({ order })} />
              <Slider label="Desfase" min={0} max={100} value={motion.stagger} reset={createTextMotion(motion.id).stagger} format={percent} onChange={(stagger) => set({ stagger }, SETTLED)} />
            </MoreButton>
          )
        }
      />
    </>
  )
}

/** What the words in hand do while they are there. */
function TextStanding({ clip: { emphasis }, change }: { clip: TextClip; change: ClipChange }) {
  const shown = emphasis ?? createTextEmphasis('wave')
  const { whole = false } = findEmphasis(shown.id)
  const set = (patch: Partial<TextEmphasis>, wait = 0) => change((own) => (own.emphasis ? { emphasis: { ...own.emphasis, ...patch } } : {}), Object.keys(patch).join(), wait)
  return (
    <>
      <Section title="Efecto">
        <Dimmed on={!emphasis}>
          <Slider label="Intensidad" min={5} max={100} value={shown.amount} reset={25} format={percent} onChange={(amount) => set({ amount }, SETTLED)} />
          <Slider label="Periodo" {...TIMES.period} step={100} value={shown.period} reset={1_000} format={secondsName} disabled={Boolean(emphasis) && whole} onChange={(period) => set({ period }, SETTLED)} />
        </Dimmed>
      </Section>
      <Units value={emphasis?.unit ?? null} disabled={!emphasis} onChange={(unit) => set({ unit })} />
    </>
  )
}

/** Changes the text in hand, and plays the part of it that the settings are about. */
type ClipChange = (change: (clip: TextClip) => Partial<TextClip>, kind: string, wait?: number) => void

function TextMoving() {
  const { slide, phase, animate } = useStudio()
  const clips = useClips()
  const clip = heldClip(slide)
  if (!clip) return null
  const change: ClipChange = (patchOf, kind, wait) =>
    void animate(
      (s) => {
        const own = heldClip(s)
        return own ? patchHeldClip(s, patchOf(own)) : s
      },
      { slideId: slide.id, kind: 'text', id: clip.id },
      { part: phase, kind, wait },
    )
  const pictureOf = (passing: Passing, motion: TextMotion | null) => {
    if (!motion) return NONE
    const Icon = textMotionIcon(motion.id, passing)
    return <Icon size={18} />
  }
  const Emphasis = clip.emphasis && EMPHASIS_ICONS[clip.emphasis.id]
  return (
    <>
      <Phases
        options={{
          enter: { label: 'Entrada', picture: pictureOf('enter', clip.enter) },
          middle: { label: 'Énfasis', picture: Emphasis ? <Emphasis size={18} /> : NONE },
          exit: { label: 'Salida', picture: pictureOf('exit', clip.exit) },
        }}
      />
      <Veiled on={clip.hidden} title="El texto está oculto" onShow={clips.toggle}>
        <div className="grid grid-cols-1 gap-5">{phase === 'middle' ? <TextStanding clip={clip} change={change} /> : <TextPassing key={phase} clip={clip} passing={phase} change={change} />}</div>
      </Veiled>
    </>
  )
}

// ─── The slide ──────────────────────────────────────────────────────────────

/** What a slide takes to give way to the next one, or nothing when it is the last. */
export function TransitionTime({ slide, title }: { slide: Slide; title: string }) {
  const { doc, animate } = useStudio()
  const { transition, duration } = slide.animation
  const next = doc.slides[doc.slides.indexOf(slide) + 1]
  if (!next) return null
  return (
    <Section title={title}>
      <Dimmed on={!transition}>
        <Lasting
          value={(transition ?? DEFAULT_TRANSITION).duration}
          max={Math.min(TIMES.motion.max, duration, next.animation.duration)}
          reset={DEFAULT_TRANSITION.duration}
          onChange={(duration) => animate((s) => (s.animation.transition ? { ...s, animation: { ...s.animation, transition: { ...s.animation.transition, duration } } } : s), { slideId: slide.id, kind: 'transition' }, { kind: 'duration', wait: SETTLED })}
        />
      </Dimmed>
    </Section>
  )
}

function SlideMoving() {
  const { doc, slide, updateSlide } = useStudio()
  const { parallax } = slide.animation
  return (
    <>
      <Section title="Fondo">
        <Segmented
          label="Cómo acompaña el fondo a la cámara"
          options={[
            { id: 'still', label: 'Quieto' },
            { id: 'parallax', label: 'Paralaje', title: 'Paralaje: el fondo sigue a la cámara desde más lejos' },
          ]}
          value={parallax ? 'parallax' : 'still'}
          onChange={(id) => updateSlide((s) => ({ ...s, animation: { ...s.animation, parallax: id === 'parallax' } }))}
        />
      </Section>
      <TransitionTime slide={getActiveSlide(doc)} title="Transición" />
    </>
  )
}

// ─── All of it ──────────────────────────────────────────────────────────────

/** What can be done to several things at once. */
export function SeveralPicked() {
  const { picks } = useStudio()
  const { hidden, toggle, remove } = useClips()
  return (
    <div className="h-full min-h-72 grid content-center gap-5">
      <div className="grid justify-items-center gap-1 text-center">
        <IconStack2 size={30} className="text-[var(--ink-2)]" />
        <p className="mt-2 text-[14px]">{picks.length} bloques elegidos</p>
        <p className="text-[12px] leading-4 text-[var(--ink-3)]">Pulsa uno para editarlo.</p>
      </div>
      <HideDelete sound={picks.every(isSound)} hidden={hidden} onHide={toggle} onDelete={remove} />
    </div>
  )
}

export function AnimatePanel() {
  const { tab, state } = useStudio()
  // Without a mockup, or without words, what there is to do is add them.
  if (tab === 'mockup' && !state.hasMockup) return <MockupPanel />
  if (tab === 'text' && state.texts.length === 0) return <TextPanel />
  return <div className="grid grid-cols-1 gap-5">{tab === 'slide' ? <SlideMoving /> : tab === 'mockup' ? <MockupMoving /> : <TextMoving />}</div>
}
