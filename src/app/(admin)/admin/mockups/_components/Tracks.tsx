'use client'

// What there is on the timeline of each slide: its texts, what the camera does
// and what its devices show, one track under the other.

import { memo, useMemo, useState, type ComponentType, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { IconAperture, IconArrowRight, IconArrowsMove, IconChevronRight, IconCircleOff, IconDots, IconEyeOff, IconGauge, IconKeyframes, IconLayoutGrid, IconPhotoFilled, IconPhotoOff, IconRotate3d, IconVideoFilled, IconVolumeOff, IconZoomIn } from '@tabler/icons-react'
import {
  NEW_CLIP,
  TIMES,
  changesOf,
  curvePath,
  deviceForSlot,
  findDevice,
  findMockupMotion,
  frameAt,
  isOpening,
  labelOf,
  overrun,
  passingTime,
  pickedKey,
  playedSpan,
  rampOf,
  roomAt,
  roomToOpen,
  secondsName,
  seenFrom,
  speedName,
  standAt,
  textClips,
  wordsOfClip,
  type CurveId,
  type Footage,
  type Move,
  type MoveChange,
  type MoveEnd,
  type Passing,
  type Picked,
  type PickedClip,
  type Point,
  type Slide,
  type SoundKind,
  type Span,
} from '@/lib/mockup'
import css from './studio.module.css'
import { useFilmstrip } from './filmstrip'
import { Preview } from './Preview'
import { cx } from './ui'

/** Heights of the tracks and of what goes in them, in px. */
export type Sizes = { track: Record<TrackKind, number>; block: Record<TrackKind, number>; /** Whether there is room for a picture of what the camera sees. */ pictures: boolean }
type TrackKind = 'text' | 'move' | 'media' | 'sound'
export const SIZES: Record<'normal' | 'compact', Sizes> = {
  normal: { track: { text: 42, move: 56, media: 56, sound: 42 }, block: { text: 30, move: 44, media: 44, sound: 30 }, pictures: true },
  compact: { track: { text: 30, move: 32, media: 56, sound: 30 }, block: { text: 24, move: 24, media: 44, sound: 24 }, pictures: false },
}

/** What a menu is about: a block, or the screen of a device. */
export type MenuTarget = PickedClip | { slideId: string; slot: number }

/** What can be done to the blocks with the pointer. It is always the same object. */
export type Gestures = {
  /** Takes a block, or one of its ends. */
  take: (e: PointerEvent, picked: Picked, edge?: 'start' | 'end') => void
  /** Chooses a block without the pointer. */
  choose: (picked: Picked) => void
  /** Takes the end of a slide. */
  stretch: (e: PointerEvent, slideId: string) => void
  /** Makes a slide some ms longer, or shorter. */
  lengthen: (slideId: string, by: number) => void
  /** A press where there is nothing: adds a block, unless it goes somewhere. */
  press: (e: PointerEvent, slideId: string, kind: 'text' | 'move') => void
  pressMedia: (e: PointerEvent, slideId: string, slot: number) => void
  /** Takes the video of a device, or one of its ends. */
  takeVideo: (e: PointerEvent, slideId: string, slot: number, edge?: 'start' | 'end') => void
  /** A press where nothing is heard: chooses where the next sound goes, unless it goes somewhere. */
  pressSound: (e: PointerEvent, kind: SoundKind) => void
  /** Gives a slide a move to open with. */
  open: (slideId: string) => void
  /** @param point Where it was pressed, when the menu goes there. */
  showMenu: (anchor: HTMLElement, target: MenuTarget, point?: Point) => void
  /** Shows a track for each device of a slide, or only one for all of them. */
  unfold: (slideId: string) => void
  /** Time of a slide, or of the whole film, under a point of the window. */
  timeIn: (slideId: string, x: number) => number
  timeAt: (x: number) => number
}

export const px = (ms: number, scale: number) => (ms * scale) / 1_000
/** Triplets of the colours of the tracks, to be used at any strength. */
export const TONE = { text: '255 0 225', move: '0 90 255', sound: '255 50 60' }

/** What stays in sight while a block goes by, in its middle or as close to it as it can. */
export const IN_SIGHT = 'sticky left-[76px] right-3 min-w-0'

/** Black capsule that hangs from what the pointer is over, and opens its menu. */
function Dots({ label, onOpen }: { label: string; onOpen: (anchor: HTMLElement) => void }) {
  return (
    <span className="absolute inset-x-0 -bottom-[13px] z-20 flex justify-center pointer-events-none">
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => onOpen(e.currentTarget)}
        className={cx(IN_SIGHT, 'h-[26px] w-[50px] shrink-0 grid place-items-center rounded-[6px] bg-[var(--control)] text-[var(--ink)] opacity-0 transition-opacity hover:bg-[var(--over)] focus-visible:opacity-100 focus-visible:pointer-events-auto group-hover/block:opacity-100 group-hover/block:pointer-events-auto')}
      >
        <IconDots size={16} />
      </button>
    </span>
  )
}

/** The outline of what could be there. */
export const Dashes = () => (
  <svg aria-hidden className="absolute inset-0 size-full pointer-events-none">
    <rect x="0.75" y="0.75" rx="12" fill="none" stroke="rgba(240,240,240,0.12)" strokeWidth="1.5" strokeDasharray="6 4" style={{ width: 'calc(100% - 1.5px)', height: 'calc(100% - 1.5px)' }} />
  </svg>
)

/** What to do with a track while there is nothing in it. While its settings are open it is outlined, and in its colour. */
export function Invitation({ tone, icon, adds, careful, height, lit, left = 0, width = '100%' }: { tone: keyof typeof TONE; icon: ReactNode; /** What a press adds to it. */ adds: string; careful: boolean; height: number; lit: boolean; /** Where to say it. */ left?: number; width?: number | string }) {
  return (
    <span aria-hidden className="absolute inset-0 pointer-events-none">
      {lit && (
        <span className="absolute inset-x-0 top-1/2 -translate-y-1/2" style={{ height }}>
          <Dashes />
        </span>
      )}
      <span className="absolute inset-y-0 flex items-center justify-center" style={{ left, width }}>
        <span className={cx(IN_SIGHT, 'flex items-center gap-2.5 text-[14px]')} style={{ color: lit ? `rgb(${TONE[tone]} / 0.6)` : 'var(--ink-3)' }}>
          <span className="shrink-0">{icon}</span>
          <span className="truncate">{`${careful ? 'Alt + clic' : 'Pulsa aquí'} para añadir ${adds}`}</span>
        </span>
      </span>
    </span>
  )
}

type BlockProps = {
  picked: PickedClip
  name: string
  tone: keyof typeof TONE
  span: Span
  scale: number
  height: number
  /** The least it takes, in px, however short it is. */
  least?: number
  /** Whether it is chosen. */
  on: boolean
  hidden?: boolean
  /** Which of its ends can be taken. */
  ends?: ('start' | 'end')[]
  gestures: Gestures
  children?: ReactNode
}

export function Block({ picked, name, tone, span, scale, height, least = 4, on, hidden = false, ends = ['start', 'end'], gestures, children }: BlockProps) {
  const width = Math.max(least, px(span.end - span.start, scale) - 1)
  const Hidden = tone === 'sound' ? IconVolumeOff : IconEyeOff
  return (
    <div
      data-block={pickedKey(picked)}
      onContextMenu={(e) => {
        e.preventDefault()
        gestures.showMenu(e.currentTarget, picked, { x: e.clientX, y: e.clientY })
      }}
      className={cx('group/block absolute top-1/2 -translate-y-1/2 hover:z-10', on && 'z-10')}
      style={{ left: px(span.start, scale) + 0.5, width, height }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-pressed={on}
        aria-label={`${name}, ${secondsName(span.start)} – ${secondsName(span.end)}`}
        onPointerDown={(e) => gestures.take(e, picked)}
        onKeyDown={(e) => e.key === 'Enter' && gestures.choose(picked)}
        className={cx('absolute inset-0 overflow-clip rounded-[8px] touch-none cursor-pointer transition-[background-color,box-shadow]', hidden && 'opacity-45')}
        style={{ '--tone': TONE[tone], background: `rgb(var(--tone) / ${on ? 0.8 : 0.22})`, boxShadow: `inset 0 0 0 1px ${on ? 'rgba(240,240,240,0.85)' : 'rgb(var(--tone) / 0.12)'}` } as CSSProperties}
      >
        <span className="absolute inset-0 px-3 flex items-center justify-center">
          {children}
          {hidden && <Hidden size={14} className="relative ml-1.5 shrink-0" />}
        </span>
      </div>
      {ends.map((edge) => (
        <span key={edge} aria-hidden onPointerDown={(e) => gestures.take(e, picked, edge)} className={cx('absolute inset-y-0 w-2.5 max-w-[34%] cursor-ew-resize touch-none', edge === 'start' ? 'left-0' : 'right-0')}>
          <span className={cx('absolute inset-y-[7px] w-[2.5px] rounded-full bg-white/75 shadow-[0_0_3px_rgba(0,0,0,0.5)]', edge === 'start' ? 'left-[5px]' : 'right-[5px]', !on && 'opacity-0 group-hover/block:opacity-100')} />
        </span>
      ))}
      <Dots label={`Opciones: ${name}`} onOpen={(anchor) => gestures.showMenu(anchor, picked)} />
    </div>
  )
}

// ─── Text and camera ────────────────────────────────────────────────────────

/** @param chosen Keys of what is picked. */
const isOn = (chosen: string, picked: Picked) => chosen.split(' ').includes(pickedKey(picked))

/** What a press adds to each track. */
const ADDS = {
  text: { name: 'texto', icon: <span className="text-[17px] leading-none font-normal">Aa</span> },
  move: { name: 'un movimiento', icon: <IconKeyframes size={19} /> },
}

/** Where a track is still free: a press adds something to it, which is told before it is pressed. */
function Free({ slide, kind, spans, scale, height, careful, gestures, empty, lit }: { slide: Slide; kind: 'text' | 'move'; spans: Span[]; scale: number; height: number; careful: boolean; gestures: Gestures; /** Where to say what can be done with it, while there is nothing in it. */ empty: Span | null; /** Whether its settings are open. */ lit: boolean }) {
  const [ghost, setGhost] = useState<Span | null>(null)
  return (
    <div
      className="absolute inset-0 cursor-pointer"
      onPointerMove={(e) => {
        const wanted = e.pointerType === 'mouse' && e.buttons === 0 && (!careful || e.altKey)
        setGhost(wanted ? roomAt(spans, gestures.timeIn(slide.id, e.clientX), NEW_CLIP, slide.animation.duration) : null)
      }}
      onPointerLeave={() => setGhost(null)}
      onPointerDown={(e) => {
        setGhost(null)
        gestures.press(e, slide.id, kind)
      }}
    >
      {empty && !ghost && <Invitation tone={kind} icon={ADDS[kind].icon} adds={ADDS[kind].name} careful={careful} height={height} lit={lit} left={px(empty.start, scale)} width={px(empty.end - empty.start, scale)} />}
      {ghost && (
        <span aria-hidden className="absolute top-1/2 -translate-y-1/2 grid place-items-center overflow-hidden rounded-[8px] text-[15px] text-white pointer-events-none" style={{ left: px(ghost.start, scale) + 0.5, width: px(ghost.end - ghost.start, scale) - 1, height, background: `rgb(${TONE[kind]})` }}>
          {kind === 'text' ? 'Aa' : <IconKeyframes size={18} />}
        </span>
      )}
    </div>
  )
}

/** How high in a block the end of a way is drawn, for there to be room for those that go past it. */
const HIGH = 0.82

/** The way to somewhere, drawn as its speed: up to `ramp` px along a block, and there from then on. */
const Way = ({ curve, ramp, width, height }: { curve: CurveId; ramp: number; width: number; height: number }) => (
  <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full">
    <path d={`${curvePath(curve, { width: ramp, height: height * HIGH })}L${width} 0V${height * HIGH}Z`} transform={`translate(0 ${height * (1 - HIGH)})`} fill="rgba(0,0,0,0.22)" />
  </svg>
)

const CHANGES: Record<MoveChange, { label: string; icon: ComponentType<{ size?: number; className?: string }> }> = {
  layout: { label: 'Composición', icon: IconLayoutGrid },
  zoom: { label: 'Zoom', icon: IconZoomIn },
  tilt: { label: 'Inclinación', icon: IconRotate3d },
  place: { label: 'Posición', icon: IconArrowsMove },
  portrait: { label: 'Retrato', icon: IconAperture },
}
/** As many as fit in the name of a block. */
const TOLD = 2
/** What the name of a move takes, in px, and that of one that opens a slide. */
const NAME = { move: 190, opening: 112 }

/** What the camera does at one of the ends of a move. */
function Changes({ slide, move, end, named = false }: { slide: Slide; move: Move; end: MoveEnd; named?: boolean }) {
  const changes = changesOf(slide.state, standAt(slide.state, move, end)).slice(0, TOLD)
  if (changes.length === 0) return named ? 'Sin cambios' : <IconCircleOff size={13} />
  return changes.map((change) => {
    const { label, icon: Icon } = CHANGES[change]
    return (
      <span key={change} className="flex items-center gap-1">
        <Icon size={13} />
        {named && label}
      </span>
    )
  })
}

/** What a move is for, in a word or two. @param brief Whether there is only room for a line. */
function MoveName({ slide, move, brief }: { slide: Slide; move: Move; brief: boolean }) {
  return (
    <span className="min-w-0 text-[11px] leading-[14px]">
      {!brief && <span className="mb-[3px] block font-normal text-[var(--ink-2)]">Movimiento</span>}
      <span className={cx('flex items-center whitespace-nowrap', isOpening(move) ? 'gap-1.5' : 'gap-2.5')}>
        {isOpening(move) ? (
          <>
            <Changes slide={slide} move={move} end="start" />
            <IconArrowRight size={12} className="text-[var(--ink-2)]" />
            <Changes slide={slide} move={move} end="end" />
          </>
        ) : (
          <Changes named slide={slide} move={move} end="end" />
        )}
      </span>
    </span>
  )
}

/** The canvas as the camera sees it from one of the ends of a move. */
function MovePicture({ slide, move, end, width, height }: { slide: Slide; move: Move; end: MoveEnd; width: number; height: number }) {
  const shown = useMemo(() => ({ ...slide, state: seenFrom(slide.state, standAt(slide.state, move, end)) }), [slide, move, end])
  return (
    <span data-outset={end === 'start' || undefined} className="shrink-0 overflow-hidden rounded-[6px]">
      <Preview slide={shown} width={width} height={height} cover />
    </span>
  )
}

/** Room for a picture between the two ends of a block, in px. */
const BESIDE = 26

/** What a move does, as far as there is room to tell it: where the camera gets to or, of one that opens a slide, where from and where to. */
function MoveBody({ slide, move, width, picture }: { slide: Slide; move: Move; width: number; picture: { width: number; height: number } | null }) {
  const opening = isOpening(move)
  const both = opening && picture !== null && width > 2 * picture.width + BESIDE
  const pictured = picture !== null && width > picture.width + BESIDE
  const taken = both ? 2 * picture.width : pictured ? picture.width : 0
  return (
    // With one at each end, they go up to the very edges of the block.
    <span className={cx(both ? 'relative -mx-[9.5px] w-full shrink-0 grow justify-between' : IN_SIGHT, 'flex items-center gap-2.5')}>
      {pictured && <MovePicture slide={slide} move={move} end={opening ? 'start' : 'end'} {...picture} />}
      {width > taken + (opening ? NAME.opening : NAME.move) && <MoveName slide={slide} move={move} brief={picture === null} />}
      {both && <MovePicture slide={slide} move={move} end="end" {...picture} />}
    </span>
  )
}

function Moves({ slide, scale, sizes, chosen, careful, gestures, active, turn }: SceneParts) {
  const { state, animation } = slide
  const { moves, duration } = animation
  const height = sizes.block.move
  const picture = sizes.pictures ? { width: Math.round(Math.min(72, ((height - 5) * state.width) / state.height)), height: height - 5 } : null
  const intro = active && state.hasMockup ? roomToOpen(animation) : null
  return (
    <div className={cx('relative', (state.hideMockup || !state.hasMockup) && 'opacity-40')} style={{ height: sizes.track.move }}>
      <Free slide={slide} kind="move" spans={moves} scale={scale} height={height} careful={careful} gestures={gestures} empty={intro && moves.length === 0 ? { start: intro.end, end: duration } : null} lit={turn === 'move'} />
      {intro && px(intro.end, scale) > 24 && (
        <button
          type="button"
          title="Empezar la diapositiva con un movimiento"
          aria-label="Empezar la diapositiva con un movimiento"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => gestures.open(slide.id)}
          className="absolute left-0 top-1/2 -translate-y-1/2 flex items-center justify-center gap-1.5 overflow-hidden rounded-[8px] bg-white/[0.06] text-[14px] text-[var(--ink-3)] transition-colors hover:bg-white/[0.1] hover:text-[var(--ink-2)]"
          style={{ width: px(intro.end, scale), height }}
        >
          <Dashes />
          <IconKeyframes size={16} className="shrink-0" />
          {px(intro.end, scale) > 78 && 'Intro'}
        </button>
      )}
      {moves.map((move, i) => {
        const picked: PickedClip = { slideId: slide.id, kind: 'move', id: move.id }
        const width = px(move.end - move.start, scale)
        return (
          <Block key={move.id} picked={picked} name={isOpening(move) ? 'Intro' : `Movimiento ${i + 1}`} tone="move" span={move} scale={scale} height={height} on={isOn(chosen, picked)} hidden={move.hidden} gestures={gestures}>
            <Way curve={move.curve} ramp={Math.min(width, px(rampOf(move), scale))} width={width} height={height} />
            <MoveBody slide={slide} move={move} width={width} picture={picture} />
          </Block>
        )
      })}
    </div>
  )
}

function Texts({ slide, scale, sizes, chosen, careful, gestures, active, turn }: SceneParts) {
  const clips = textClips(slide)
  const height = sizes.block.text
  return (
    <div className={cx('relative', slide.state.hideText && 'opacity-40')} style={{ height: sizes.track.text }}>
      <Free slide={slide} kind="text" spans={clips} scale={scale} height={height} careful={careful} gestures={gestures} empty={active && clips.length === 0 ? { start: 0, end: slide.animation.duration } : null} lit={turn === 'text'} />
      {clips.map((clip) => {
        const picked: PickedClip = { slideId: slide.id, kind: 'text', id: clip.id }
        const words = wordsOfClip(slide.state, clip)
          .texts.map(({ content }) => labelOf(content).trim())
          .filter(Boolean)
          .join(' · ')
        return (
          <Block key={clip.id} picked={picked} name={`Texto: ${words || 'vacío'}`} tone="text" span={clip} scale={scale} height={height} on={isOn(chosen, picked)} hidden={clip.hidden} gestures={gestures}>
            <span className={cx(IN_SIGHT, 'flex items-center gap-2 text-[11px] leading-[14px]')}>
              <span className="text-[14px]">Aa</span>
              <span className="truncate">{words}</span>
            </span>
          </Block>
        )
      })}
    </div>
  )
}

// ─── What the devices show ──────────────────────────────────────────────────

/** The device whose screen stands for all of them. */
const leadSlot = ({ state, media }: Slide) => {
  const first = media.slice(0, state.count).findIndex((m) => m.image)
  return Math.max(0, first)
}

/** What a device shows, over whatever is behind. */
function MediaName({ device, icon: Glyph, veiled, children }: { device: string; icon: ComponentType<{ size?: number; className?: string }>; veiled: boolean; children: ReactNode }) {
  return (
    <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
      <span className={cx(IN_SIGHT, 'px-16 h-full flex items-center gap-2', veiled && 'bg-[linear-gradient(90deg,transparent,rgba(14,14,14,0.86)_30%,rgba(14,14,14,0.86)_70%,transparent)]')}>
        <Glyph size={17} className="shrink-0" />
        <span className="min-w-0 text-[11px] leading-[14px] [text-shadow:0_1px_3px_rgba(0,0,0,0.6)]">
          <span className="block truncate font-normal text-[var(--ink-2)]">{device}</span>
          <span className="mt-[3px] flex items-center gap-1 whitespace-nowrap">{children}</span>
        </span>
      </span>
    </span>
  )
}

/** Most pictures in a row; from there on, each one is repeated. */
const MOST_FRAMES = 160
/** Px it takes to say that a video stands still, by itself or beside a button. */
const PAUSE = 74
const PAUSE_BESIDE = 176

/** The one asked for or, until it comes, the closest there is. */
function closestFrame(frames: (string | null)[], at: number, fallback: string | null): string | null {
  for (let away = 0; away < frames.length; away++) {
    const found = frames[at - away] ?? frames[at + away]
    if (found) return found
  }
  return fallback
}

/** The part of a video that is played, frame by frame. Before and after, it stands still. */
function VideoClip({ slide, slot, footage, device, scale, height, active, held, beside, gestures }: { slide: Slide; slot: number; footage: Footage; device: string; scale: number; height: number; active: boolean; held: boolean; /** Whether there is a button at the start of the track. */ beside: boolean; gestures: Gestures }) {
  const frames = useFilmstrip(footage)
  const total = px(slide.animation.duration, scale) - 1
  const { start, end } = playedSpan(footage)
  const left = px(start, scale)
  const width = Math.max(4, px(end - start, scale))
  const right = Math.min(total, left + width)
  const each = Math.max((height * footage.width) / footage.height, width / MOST_FRAMES)
  const pause = 'absolute inset-y-0 flex items-center text-[11px] text-[var(--ink-3)] pointer-events-none'
  return (
    <>
      {left > (beside ? PAUSE_BESIDE : PAUSE) && (
        <span className={cx(pause, 'left-0 justify-end pr-3')} style={{ width: left }}>
          En pausa
        </span>
      )}
      {total - right > PAUSE && (
        <span className={cx(pause, 'right-0 pl-3')} style={{ width: total - right }}>
          En pausa
        </span>
      )}
      <div onPointerDown={(e) => gestures.takeVideo(e, slide.id, slot)} className="absolute inset-y-0 overflow-clip rounded-[8px] bg-[var(--control)] touch-none" style={{ left, width: right - left }}>
        <span aria-hidden className="absolute inset-0 flex">
          {Array.from({ length: Math.ceil((right - left) / each) }, (_, i) => {
            const at = frameAt(footage, start + ((i + 0.5) * each * 1_000) / scale)
            const frame = closestFrame(frames, Math.min(frames.length - 1, Math.floor((at / footage.duration) * frames.length)), slide.media[slot].thumb)
            return <span key={i} className="shrink-0 h-full" style={{ width: each, background: `url("${frame}") 0 0 / auto 100% repeat-x` }} />
          })}
        </span>
        <MediaName device={device} icon={IconVideoFilled} veiled>
          Vídeo
          <IconGauge size={13} className="ml-1" />
          {speedName(footage.speed)}
          <span className="ml-1">{secondsName(end - start)}</span>
          {footage.sound === false && <IconVolumeOff size={13} className="ml-1" />}
        </MediaName>
        {active &&
          (['start', 'end'] as const).map((edge) =>
            edge === 'end' && left + width > total + 1 ? null : (
              <span key={edge} aria-hidden onPointerDown={(e) => gestures.takeVideo(e, slide.id, slot, edge)} className={cx('absolute inset-y-0 w-3 max-w-[34%] cursor-ew-resize touch-none', edge === 'start' ? 'left-0' : 'right-0')}>
                <span className={cx('absolute inset-y-[7px] w-[2.5px] rounded-full bg-white/90 shadow-[0_0_4px_rgba(0,0,0,0.6)] transition-opacity', edge === 'start' ? 'left-[6px]' : 'right-[6px]', !held && 'opacity-0 group-hover/block:opacity-100')} />
              </span>
            ),
          )}
      </div>
    </>
  )
}

const PASSINGS: Passing[] = ['enter', 'exit']

/** How the mockup comes and goes, over what its devices show: in the dark until it is there. */
const Fades = ({ slide: { id: slideId, animation }, scale, height, chosen }: { slide: Slide; scale: number; height: number; chosen: string }) =>
  PASSINGS.map((kind) => {
    const motion = animation[kind]
    if (!motion) return null
    const width = px(passingTime(motion, animation.duration), scale)
    const way = curvePath(motion.curve, { width, height: height * HIGH })
    return (
      <svg key={kind} aria-hidden viewBox={`0 0 ${width} ${height}`} className={cx('absolute top-0 pointer-events-none', kind === 'enter' ? 'left-0' : 'right-0 -scale-x-100')} style={{ width, height }}>
        <g transform={`translate(0 ${height * (1 - HIGH)})`} fill="none">
          <path d={`${way}V${-height}H0Z`} fill="rgba(14,14,14,0.62)" />
          <path d={way} stroke={isOn(chosen, { slideId, kind }) ? '#f0f0f0' : 'rgba(240,240,240,0.5)'} strokeWidth="1.5" />
        </g>
      </svg>
    )
  })

/** Where the mockup is there at last, and where it starts to go: each of them can be taken somewhere else. */
const FadeHandles = ({ slide: { id: slideId, animation }, scale, chosen, gestures }: { slide: Slide; scale: number; chosen: string; gestures: Gestures }) =>
  PASSINGS.map((kind) => {
    const motion = animation[kind]
    if (!motion) return null
    const picked: Picked = { slideId, kind }
    const coming = kind === 'enter'
    const time = passingTime(motion, animation.duration)
    const name = `${coming ? 'Entrada' : 'Salida'}: ${findMockupMotion(motion.id)[kind]}, ${secondsName(time)}`
    return (
      <button
        key={kind}
        type="button"
        title={name}
        aria-label={name}
        data-block={pickedKey(picked)}
        onPointerDown={(e) => gestures.take(e, picked, coming ? 'end' : 'start')}
        onKeyDown={(e) => e.key === 'Enter' && gestures.choose(picked)}
        className={cx('absolute top-[-5px] z-10 size-[22px] -translate-x-1/2 grid place-items-center cursor-ew-resize touch-none transition-opacity focus-visible:opacity-100 group-hover/row:opacity-100', !isOn(chosen, picked) && 'opacity-0')}
        style={{ left: px(coming ? time : animation.duration - time, scale) }}
      >
        <span className="size-2.5 rounded-full bg-[#f0f0f0] shadow-[0_0_0_2px_#0e0e0e]" />
      </button>
    )
  })

function MediaBlock({ slide, slot, scale, active, held, height, chosen, gestures, children }: { slide: Slide; slot: number; scale: number; active: boolean; /** Whether it is what the settings are about. */ held: boolean; height: number; chosen: string; gestures: Gestures; children?: ReactNode }) {
  const { state, media, animation } = slide
  const { thumb, image, video } = media[slot]
  const device = findDevice(deviceForSlot(state, slot).deviceId).label
  const name = `${device}: ${video ? 'vídeo' : image ? 'imagen' : 'sin captura'}`
  const missing = video ? overrun(slide) : 0
  const target = { slideId: slide.id, slot }
  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault()
        if (image) gestures.showMenu(e.currentTarget, target, { x: e.clientX, y: e.clientY })
      }}
      className="group/block absolute inset-x-[0.5px] top-1/2 -translate-y-1/2"
      style={{ height }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={name}
        onPointerDown={(e) => gestures.pressMedia(e, slide.id, slot)}
        className={cx('absolute inset-0 overflow-clip rounded-[8px] cursor-pointer', video ? 'bg-[var(--control)]' : 'bg-[rgb(0_90_255/0.14)]')}
        // As many times as they fit, like the frames of a film.
        style={image && !video ? { background: `url("${thumb ?? image}") 0 0 / auto 100% repeat-x #0e0e0e` } : undefined}
      >
        {video ? (
          <VideoClip slide={slide} slot={slot} footage={video} device={device} scale={scale} height={height} active={active} held={held} beside={Boolean(children)} gestures={gestures} />
        ) : (
          <MediaName device={device} icon={image ? IconPhotoFilled : IconPhotoOff} veiled={image !== null}>
            {image ? `Imagen  ${secondsName(animation.duration)}` : 'Sin captura'}
          </MediaName>
        )}
        <Fades slide={slide} scale={scale} height={height} chosen={chosen} />
        {held && <span aria-hidden className="absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(240,240,240,0.9)] pointer-events-none" />}
      </div>
      {children}
      {missing > 0 && (
        <span className="absolute inset-0 px-2 flex items-center justify-end pointer-events-none">
          <button
            type="button"
            title="Alargar la diapositiva para que quepa el vídeo entero"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => gestures.lengthen(slide.id, missing)}
            className="sticky right-2 h-8 pl-3 pr-1.5 flex items-center gap-1 rounded-[6px] bg-[var(--control)] text-[14px] pointer-events-auto transition-colors hover:bg-[var(--over)]"
          >
            +{secondsName(missing)}
            <IconChevronRight size={16} />
          </button>
        </span>
      )}
      {image && <Dots label={`Opciones: ${name}`} onOpen={(anchor) => gestures.showMenu(anchor, target)} />}
    </div>
  )
}

function Media({ slide, scale, sizes, active, unfolded, held, chosen, gestures }: SceneParts) {
  const { state } = slide
  const height = sizes.block.media
  if (!state.hasMockup) return <div style={{ height: sizes.track.media }} />
  const slots = unfolded ? Array.from({ length: state.count }, (_, i) => i) : [leadSlot(slide)]
  return (
    <div className={state.hideMockup ? 'opacity-40' : undefined}>
      {slots.map((slot, i) => (
        <div key={slot} className="group/row relative" style={{ height: sizes.track.media }}>
          <MediaBlock slide={slide} slot={slot} scale={scale} active={active} held={unfolded ? held === slot : held !== null} height={height} chosen={chosen} gestures={gestures}>
            {state.count > 1 && i === 0 && (
              <span className="absolute inset-0 px-2 flex items-center pointer-events-none">
                <button
                  type="button"
                  aria-expanded={unfolded}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => gestures.unfold(slide.id)}
                  className="sticky left-[72px] h-8 pl-2.5 pr-1.5 flex items-center gap-1 rounded-[6px] bg-[var(--control)] text-[14px] pointer-events-auto transition-colors hover:bg-[var(--over)]"
                >
                  {state.count} pistas
                  <IconChevronRight size={16} className={cx('transition-transform', unfolded && 'rotate-90')} />
                </button>
              </span>
            )}
          </MediaBlock>
          {i === 0 && <FadeHandles slide={slide} scale={scale} chosen={chosen} gestures={gestures} />}
        </div>
      ))}
    </div>
  )
}

// ─── A slide ────────────────────────────────────────────────────────────────

type SceneParts = {
  slide: Slide
  /** Px a second takes. */
  scale: number
  sizes: Sizes
  /** Whether it is the one being edited. */
  active: boolean
  /** Whether there is a track for each device. */
  unfolded: boolean
  /** The track whose settings are open, and the device they are about. */
  turn: 'text' | 'move' | null
  held: number | null
  /** Keys of what is picked in it. */
  chosen: string
  /** Blocks are only offered while Alt is pressed. */
  careful: boolean
  gestures: Gestures
}

export const Scene = memo(function Scene({ left, ruler, last, ...parts }: SceneParts & { /** Where it begins, in px. */ left: number; /** Height of the ruler over it. */ ruler: number; /** Whether the film ends with it. */ last: boolean }) {
  const { slide, scale, active, gestures } = parts
  const width = px(slide.animation.duration, scale)
  return (
    <div className={cx('absolute top-0', css.scene, active && css.lit)} style={{ left, width, paddingTop: ruler }}>
      <Texts {...parts} />
      <Moves {...parts} />
      <Media {...parts} />
      <span
        role="slider"
        aria-label="Duración de la diapositiva"
        aria-valuemin={TIMES.slide.min / 1_000}
        aria-valuemax={TIMES.slide.max / 1_000}
        aria-valuenow={slide.animation.duration / 1_000}
        aria-valuetext={secondsName(slide.animation.duration)}
        title={`Duración: ${secondsName(slide.animation.duration)}`}
        tabIndex={0}
        data-shown={last || undefined}
        onPointerDown={(e) => gestures.stretch(e, slide.id)}
        onKeyDown={(e) => {
          const step = { ArrowLeft: -500, ArrowRight: 500 }[e.key]
          if (!step) return
          e.preventDefault()
          e.stopPropagation()
          gestures.lengthen(slide.id, step)
        }}
        className={css.end}
      />
    </div>
  )
})
