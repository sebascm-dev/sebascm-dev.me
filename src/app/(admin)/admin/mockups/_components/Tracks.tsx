'use client'

// What there is on the timeline of each slide: its texts, what the camera does
// and what its devices show, one track under the other.

import { memo, useMemo, useState, type ComponentType, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { IconAperture, IconArrowsMove, IconChevronRight, IconDots, IconEyeOff, IconGauge, IconKeyframes, IconLayoutGrid, IconPhotoFilled, IconPhotoOff, IconRotate3d, IconVideoFilled, IconVolumeOff, IconZoomIn } from '@tabler/icons-react'
import {
  NEW_CLIP,
  TIMES,
  changesOf,
  curvePath,
  deviceForSlot,
  duringMove,
  findDevice,
  frameAt,
  labelOf,
  mockupTrack,
  overrun,
  pickedKey,
  playedSpan,
  rampOf,
  roomAt,
  roomToPass,
  secondsName,
  speedName,
  textClips,
  wordsOfClip,
  type CurveId,
  type Footage,
  type MockupMotion,
  type Move,
  type MoveChange,
  type Picked,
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
export type MenuTarget = Picked | { slideId: string; slot: number }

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
  /** Opens the settings of how the mockup comes. */
  askEntrance: () => void
  showMenu: (anchor: HTMLElement, target: MenuTarget) => void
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
        className={cx(IN_SIGHT, 'h-[26px] w-[50px] shrink-0 grid place-items-center rounded-full bg-[#0e0e0e] text-[var(--ink)] opacity-0 transition-opacity hover:bg-[#222] focus-visible:opacity-100 focus-visible:pointer-events-auto group-hover/block:opacity-100 group-hover/block:pointer-events-auto')}
      >
        <IconDots size={16} />
      </button>
    </span>
  )
}

type BlockProps = {
  picked: Picked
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
        gestures.showMenu(e.currentTarget, picked)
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
        className={cx('absolute inset-0 overflow-clip rounded-[12px] touch-none cursor-pointer transition-[background-color,box-shadow]', hidden && 'opacity-45')}
        style={{ '--tone': TONE[tone], background: `rgb(var(--tone) / ${on ? 0.8 : 0.22})`, boxShadow: `inset 0 0 0 1px ${on ? 'rgba(240,240,240,0.85)' : 'rgb(var(--tone) / 0.12)'}` } as CSSProperties}
      >
        <span className="absolute inset-0 px-3 flex items-center justify-center">
          {children}
          {hidden && <Hidden size={14} className="relative ml-1.5 shrink-0" />}
        </span>
      </div>
      {ends.map((edge) => (
        <span key={edge} aria-hidden onPointerDown={(e) => gestures.take(e, picked, edge)} className={cx('absolute inset-y-0 w-2.5 max-w-[34%] cursor-ew-resize touch-none', edge === 'start' ? 'left-0' : 'right-0')}>
          <span className={cx('absolute inset-y-[7px] w-[2.5px] rounded-full bg-white/75', edge === 'start' ? 'left-[5px]' : 'right-[5px]', !on && 'opacity-0')} />
        </span>
      ))}
      <Dots label={`Opciones: ${name}`} onOpen={(anchor) => gestures.showMenu(anchor, picked)} />
    </div>
  )
}

// ─── Text and camera ────────────────────────────────────────────────────────

/** What a press adds to each track. */
const ADDS = {
  text: { name: 'texto', icon: <span className="text-[14px]">Aa</span> },
  move: { name: 'un movimiento', icon: <IconKeyframes size={16} /> },
}

/** Where a track is still free: a press adds something to it, which is told before it is pressed. */
function Free({ slide, kind, spans, scale, height, careful, gestures, empty }: { slide: Slide; kind: 'text' | 'move'; spans: Span[]; scale: number; height: number; careful: boolean; gestures: Gestures; /** Where to say what can be done with it, while there is nothing in it. */ empty: Span | null }) {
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
      {empty && !ghost && (
        <span aria-hidden className="absolute inset-y-0 flex items-center justify-center pointer-events-none" style={{ left: px(empty.start, scale), width: px(empty.end - empty.start, scale) }}>
          <span className={cx(IN_SIGHT, 'flex items-center gap-2 text-[14px] text-[var(--ink-3)]')}>
            <span className="shrink-0">{ADDS[kind].icon}</span>
            <span className="truncate">{`${careful ? 'Alt + clic' : 'Pulsa aquí'} para añadir ${ADDS[kind].name}`}</span>
          </span>
        </span>
      )}
      {ghost && (
        <span aria-hidden className="absolute top-1/2 -translate-y-1/2 grid place-items-center overflow-hidden rounded-[12px] text-[15px] text-white pointer-events-none" style={{ left: px(ghost.start, scale) + 0.5, width: px(ghost.end - ghost.start, scale) - 1, height, background: `rgb(${TONE[kind]})` }}>
          {kind === 'text' ? 'Aa' : <IconKeyframes size={18} />}
        </span>
      )}
    </div>
  )
}

/** The way to somewhere, drawn as its speed: up to `ramp` px along a block, and there from then on. */
const Way = ({ curve, ramp, width, height, from = 0 }: { curve: CurveId; ramp: number; width: number; height: number; from?: number }) => (
  <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full">
    <path d={`M${from} ${height}L${curvePath(curve, { width: ramp, height: height * 0.82, from }).slice(1)}L${width - from} 0V${height * 0.82}Z`} transform={`translate(0 ${height * 0.18})`} fill="rgba(0,0,0,0.22)" />
  </svg>
)

const CHANGES: Record<MoveChange, { label: string; icon: ComponentType<{ size?: number; className?: string }> }> = {
  layout: { label: 'Composición', icon: IconLayoutGrid },
  zoom: { label: 'Zoom', icon: IconZoomIn },
  tilt: { label: 'Inclinación', icon: IconRotate3d },
  place: { label: 'Posición', icon: IconArrowsMove },
  portrait: { label: 'Retrato', icon: IconAperture },
}
/** As many as fit in the name of a block, and what they take of it, in px. */
const TOLD = 2
const NAME = 190

/** What a move is for, in a word or two. */
function MoveName({ slide, move }: { slide: Slide; move: Move }) {
  const changes = changesOf(slide.state, move).slice(0, TOLD)
  return (
    <span className="min-w-0 text-[11px] leading-[14px]">
      <span className="block font-normal text-[var(--ink-2)]">Movimiento</span>
      <span className="mt-[3px] flex gap-2.5 whitespace-nowrap">
        {changes.map((change) => {
          const { label, icon: Icon } = CHANGES[change]
          return (
            <span key={change} className="flex items-center gap-1">
              <Icon size={13} />
              {label}
            </span>
          )
        })}
        {changes.length === 0 && 'Sin cambios'}
      </span>
    </span>
  )
}

/** The canvas as the camera sees it during a move. */
function MovePicture({ slide, move, width, height }: { slide: Slide; move: Move; width: number; height: number }) {
  const shown = useMemo(() => ({ ...slide, state: duringMove(slide.state, move) }), [slide, move])
  return (
    <span className="shrink-0 overflow-hidden rounded-[9px]">
      <Preview slide={shown} width={width} height={height} cover />
    </span>
  )
}

/** The way the mockup comes or goes, drawn as its speed. */
function PassingBlock({ motion: { duration, curve }, passing, slide, scale, height, on, gestures }: { motion: MockupMotion; passing: 'enter' | 'exit'; slide: Slide; scale: number; height: number; on: boolean; gestures: Gestures }) {
  const total = slide.animation.duration
  const coming = passing === 'enter'
  return (
    <Block
      picked={{ slideId: slide.id, kind: passing }}
      name={coming ? 'Entrada' : 'Salida'}
      tone="move"
      span={coming ? { start: 0, end: duration } : { start: total - duration, end: total }}
      scale={scale}
      height={height}
      on={on}
      ends={[coming ? 'end' : 'start']}
      gestures={gestures}
    >
      <Way curve={curve} ramp={86} from={5} width={100} height={40} />
    </Block>
  )
}

/** Room for a picture between the two ends of a block, in px. */
const BESIDE = 26

function Moves({ slide, scale, sizes, chosen, careful, gestures, active }: SceneParts) {
  const { state, animation } = slide
  const { enter, exit, moves, duration } = animation
  const height = sizes.block.move
  const picture = { width: Math.round(Math.min(72, ((height - 5) * state.width) / state.height)), height: height - 5 }
  const entrance = enter ? 0 : Math.min(NEW_CLIP, roomToPass(animation, 'enter'))
  const isOn = (picked: Picked) => chosen.split(' ').includes(pickedKey(picked))
  const empty = active && state.hasMockup && moves.length === 0 ? { start: enter?.duration ?? entrance, end: duration - (exit?.duration ?? 0) } : null
  return (
    <div className={cx('relative', (state.hideMockup || !state.hasMockup) && 'opacity-40')} style={{ height: sizes.track.move }}>
      <Free slide={slide} kind="move" spans={mockupTrack(animation)} scale={scale} height={height} careful={careful} gestures={gestures} empty={empty} />
      {active && entrance >= TIMES.motion.min && px(entrance, scale) > 24 && (
        <button
          type="button"
          title="Elegir cómo entra el mockup"
          aria-label="Elegir cómo entra el mockup"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={gestures.askEntrance}
          className="absolute left-0 top-1/2 -translate-y-1/2 flex items-center justify-center gap-1.5 overflow-hidden rounded-[12px] border border-dashed border-white/[0.14] bg-white/[0.06] text-[14px] text-[var(--ink-3)] transition-colors hover:bg-white/[0.1] hover:text-[var(--ink-2)]"
          style={{ width: px(entrance, scale), height }}
        >
          <IconKeyframes size={16} className="shrink-0" />
          {px(entrance, scale) > 92 && 'Entrada'}
        </button>
      )}
      {enter && <PassingBlock motion={enter} passing="enter" slide={slide} scale={scale} height={height} on={isOn({ slideId: slide.id, kind: 'enter' })} gestures={gestures} />}
      {moves.map((move, i) => {
        const picked: Picked = { slideId: slide.id, kind: 'move', id: move.id }
        const width = px(move.end - move.start, scale)
        const pictured = sizes.pictures && width > picture.width + BESIDE
        return (
          <Block key={move.id} picked={picked} name={`Movimiento ${i + 1}`} tone="move" span={move} scale={scale} height={height} on={isOn(picked)} hidden={move.hidden} gestures={gestures}>
            <Way curve={move.curve} ramp={Math.min(width, px(rampOf(move), scale))} width={width} height={height} />
            <span className={cx(IN_SIGHT, 'flex items-center gap-2.5')}>
              {pictured && <MovePicture slide={slide} move={move} {...picture} />}
              {width > (pictured ? picture.width + NAME : NAME) && <MoveName slide={slide} move={move} />}
            </span>
          </Block>
        )
      })}
      {exit && <PassingBlock motion={exit} passing="exit" slide={slide} scale={scale} height={height} on={isOn({ slideId: slide.id, kind: 'exit' })} gestures={gestures} />}
    </div>
  )
}

function Texts({ slide, scale, sizes, chosen, careful, gestures, active }: SceneParts) {
  const clips = textClips(slide)
  const height = sizes.block.text
  return (
    <div className={cx('relative', slide.state.hideText && 'opacity-40')} style={{ height: sizes.track.text }}>
      <Free slide={slide} kind="text" spans={clips} scale={scale} height={height} careful={careful} gestures={gestures} empty={active && clips.length === 0 ? { start: 0, end: slide.animation.duration } : null} />
      {clips.map((clip) => {
        const picked: Picked = { slideId: slide.id, kind: 'text', id: clip.id }
        const words = wordsOfClip(slide.state, clip)
          .texts.map(({ content }) => labelOf(content).trim())
          .filter(Boolean)
          .join(' · ')
        return (
          <Block key={clip.id} picked={picked} name={`Texto: ${words || 'vacío'}`} tone="text" span={clip} scale={scale} height={height} on={chosen.split(' ').includes(pickedKey(picked))} hidden={clip.hidden} gestures={gestures}>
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
function VideoClip({ slide, slot, footage, device, scale, height, active, beside, gestures }: { slide: Slide; slot: number; footage: Footage; device: string; scale: number; height: number; active: boolean; /** Whether there is a button at the start of the track. */ beside: boolean; gestures: Gestures }) {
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
      <div onPointerDown={(e) => gestures.takeVideo(e, slide.id, slot)} className="absolute inset-y-0 overflow-clip rounded-[12px] bg-[#0e0e0e] touch-none" style={{ left, width: right - left }}>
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
          {!footage.sound && <IconVolumeOff size={13} className="ml-1" />}
        </MediaName>
        {active &&
          (['start', 'end'] as const).map((edge) =>
            edge === 'end' && left + width > total + 1 ? null : (
              <span key={edge} aria-hidden onPointerDown={(e) => gestures.takeVideo(e, slide.id, slot, edge)} className={cx('absolute inset-y-0 w-3 max-w-[34%] cursor-ew-resize touch-none', edge === 'start' ? 'left-0' : 'right-0')}>
                <span className={cx('absolute inset-y-[7px] w-[2.5px] rounded-full bg-white/90 shadow-[0_0_4px_rgba(0,0,0,0.6)]', edge === 'start' ? 'left-[6px]' : 'right-[6px]')} />
              </span>
            ),
          )}
      </div>
    </>
  )
}

function MediaBlock({ slide, slot, scale, active, height, gestures, children }: { slide: Slide; slot: number; scale: number; active: boolean; height: number; gestures: Gestures; children?: ReactNode }) {
  const { state, media, animation } = slide
  const { thumb, image, video } = media[slot]
  const device = findDevice(deviceForSlot(state, slot).deviceId).label
  const name = `${device}: ${video ? 'vídeo' : image ? 'imagen' : 'sin captura'}`
  const missing = video ? overrun(slide) : 0
  return (
    <div className="group/block absolute inset-x-[0.5px] top-1/2 -translate-y-1/2" style={{ height }}>
      <div
        role="button"
        tabIndex={0}
        aria-label={name}
        onPointerDown={(e) => gestures.pressMedia(e, slide.id, slot)}
        className={cx('absolute inset-0 overflow-clip rounded-[12px] cursor-pointer', video ? 'bg-[#161616]' : 'bg-[rgb(0_90_255/0.14)]')}
        // As many times as they fit, like the frames of a film.
        style={image && !video ? { background: `url("${thumb ?? image}") 0 0 / auto 100% repeat-x #0e0e0e` } : undefined}
      >
        {video ? (
          <VideoClip slide={slide} slot={slot} footage={video} device={device} scale={scale} height={height} active={active} beside={Boolean(children)} gestures={gestures} />
        ) : (
          <MediaName device={device} icon={image ? IconPhotoFilled : IconPhotoOff} veiled={image !== null}>
            {image ? `Imagen  ${secondsName(animation.duration)}` : 'Sin captura'}
          </MediaName>
        )}
        {active && <span aria-hidden className="absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(240,240,240,0.9)] pointer-events-none" />}
      </div>
      {children}
      {missing > 0 && (
        <span className="absolute inset-0 px-2 flex items-center justify-end pointer-events-none">
          <button
            type="button"
            title="Alargar la diapositiva para que quepa el vídeo entero"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => gestures.lengthen(slide.id, missing)}
            className="sticky right-2 h-8 pl-3 pr-1.5 flex items-center gap-1 rounded-full bg-[#0e0e0e] text-[14px] pointer-events-auto transition-colors hover:bg-[#222]"
          >
            +{secondsName(missing)}
            <IconChevronRight size={16} />
          </button>
        </span>
      )}
      {image && <Dots label={`Opciones: ${name}`} onOpen={(anchor) => gestures.showMenu(anchor, { slideId: slide.id, slot })} />}
    </div>
  )
}

function Media({ slide, scale, sizes, active, unfolded, gestures }: SceneParts) {
  const { state } = slide
  const height = sizes.block.media
  if (!state.hasMockup) return <div style={{ height: sizes.track.media }} />
  const slots = unfolded ? Array.from({ length: state.count }, (_, i) => i) : [leadSlot(slide)]
  return (
    <div className={state.hideMockup ? 'opacity-40' : undefined}>
      {slots.map((slot, i) => (
        <div key={slot} className="relative" style={{ height: sizes.track.media }}>
          <MediaBlock slide={slide} slot={slot} scale={scale} active={active} height={height} gestures={gestures}>
            {state.count > 1 && i === 0 && (
              <span className="absolute inset-0 px-2 flex items-center pointer-events-none">
                <button
                  type="button"
                  aria-expanded={unfolded}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => gestures.unfold(slide.id)}
                  className="sticky left-[72px] h-8 pl-2.5 pr-1.5 flex items-center gap-1 rounded-full bg-[#0e0e0e] text-[14px] pointer-events-auto transition-colors hover:bg-[#222]"
                >
                  {state.count} pistas
                  <IconChevronRight size={16} className={cx('transition-transform', unfolded && 'rotate-90')} />
                </button>
              </span>
            )}
          </MediaBlock>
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
  /** Keys of what is picked in it. */
  chosen: string
  /** Blocks are only offered while Alt is pressed. */
  careful: boolean
  gestures: Gestures
}

export const Scene = memo(function Scene({ left, ruler, ...parts }: SceneParts & { /** Where it begins, in px. */ left: number; /** Height of the ruler over it. */ ruler: number }) {
  const { slide, scale, active, gestures } = parts
  const width = px(slide.animation.duration, scale)
  return (
    <div className={cx('absolute top-0', active && css.lit)} style={{ left, width, paddingTop: ruler }}>
      <Texts {...parts} />
      <Moves {...parts} />
      <Media {...parts} />
      <span aria-hidden className="absolute inset-y-0 -right-px w-px bg-black/70 pointer-events-none" />
      {active && (
        <span
          role="slider"
          aria-label="Duración de la diapositiva"
          aria-valuemin={TIMES.slide.min / 1_000}
          aria-valuemax={TIMES.slide.max / 1_000}
          aria-valuenow={slide.animation.duration / 1_000}
          aria-valuetext={secondsName(slide.animation.duration)}
          title={`Duración: ${secondsName(slide.animation.duration)}`}
          tabIndex={0}
          onPointerDown={(e) => gestures.stretch(e, slide.id)}
          onKeyDown={(e) => {
            const step = { ArrowLeft: -500, ArrowRight: 500 }[e.key]
            if (!step) return
            e.preventDefault()
            e.stopPropagation()
            gestures.lengthen(slide.id, step)
          }}
          className="absolute inset-y-0 left-full z-10 w-7 cursor-ew-resize touch-none"
        >
          <span className="absolute left-2 top-[61px] h-16 w-[3px] rounded-full bg-[#f0f0f0] opacity-60 transition-opacity hover:opacity-100" />
        </span>
      )}
    </div>
  )
})
