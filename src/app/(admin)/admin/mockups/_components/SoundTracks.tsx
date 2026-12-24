'use client'

// What is heard along the film: its music and its effects, under the tracks of
// what is seen. They do not belong to any slide, and go by over all of them.

import { memo, useMemo, useState, type ComponentType, type CSSProperties } from 'react'
import { IconMusic, IconWaveSine } from '@tabler/icons-react'
import { envelopeOf, filmLength, pickedKey, soundSpan, soundsOn, type PickedSound, type SoundClip, type SoundKind, type Span, type StudioDoc } from '@/lib/mockup'
import { Block, IN_SIGHT, TONE, px, type Gestures, type Sizes } from './Tracks'
import { cx } from './ui'
import { Wave } from './Wave'

export const SOUND_KINDS: Record<SoundKind, { /** What it is called, and what is added to it. */ name: string; adds: string; icon: ComponentType<{ size?: number; className?: string }> }> = {
  music: { name: 'Música', adds: 'música', icon: IconMusic },
  effect: { name: 'Efectos', adds: 'efectos', icon: IconWaveSine },
}
const KINDS = ['music', 'effect'] as const

/** The tracks there are to be seen: those with something on them, and the one whose settings are open. */
export const soundTracks = (doc: StudioDoc, open: SoundKind | null) => KINDS.map((kind) => ({ kind, clips: soundsOn(doc, kind) })).filter(({ kind, clips }) => clips.length > 0 || kind === open)

/** Px that the shortest effect takes, to be seen and taken, and from which there is room for its name and for its picture. */
const LEAST = 12
const ROOM = { name: 60, icon: 110 }
/** Ms that an effect is offered to take, before knowing which one it will be. */
const OFFERED = 800

const SoundBlock = memo(function SoundBlock({ clip, total, scale, height, on, silent, gestures }: { clip: SoundClip; /** Ms the film lasts. */ total: number; scale: number; height: number; on: boolean; silent: boolean; gestures: Gestures }) {
  const { id, kind, sound, start, from } = clip
  const { icon: Icon } = SOUND_KINDS[kind]
  const end = Math.min(total, soundSpan(clip, total).end)
  const length = end - start
  const width = Math.max(LEAST, px(length, scale) - 1)
  // Half as loud is seen half as tall.
  const turns = useMemo(() => envelopeOf(clip, total).map(({ at, level }) => ({ at: (at - start) / length, level: Math.sqrt(level) })), [clip, total, start, length])
  const color = on ? 'rgba(255, 255, 255, 0.6)' : `rgb(${TONE.sound} / 0.75)`
  return (
    <Block picked={{ kind, id }} name={sound.label} tone="sound" span={{ start, end }} scale={scale} height={height} least={LEAST} on={on} hidden={clip.hidden || silent} gestures={gestures}>
      <Wave sound={sound} from={from} length={length} loop={kind === 'music'} turns={turns} width={width} height={height - 6} color={color} className="absolute left-0 top-[3px]" />
      {width > ROOM.name && (
        // Its own shade, for the name to be read over the wave.
        <span className={cx(IN_SIGHT, '-mx-2 h-full px-3 flex items-center gap-1.5 text-[11px] leading-[14px]')} style={{ '--shade': `color-mix(in srgb, #181818, rgb(var(--tone)) ${on ? 80 : 22}%)`, background: 'linear-gradient(90deg, transparent, var(--shade) 11px, var(--shade) calc(100% - 11px), transparent)' } as CSSProperties}>
          {width > ROOM.icon && <Icon size={14} className="shrink-0" />}
          <span className="truncate">{sound.label}</span>
        </span>
      )}
    </Block>
  )
})

/** The stretch that the next sound would take, if it is put at a time. */
function offered(clips: SoundClip[], kind: SoundKind, at: number, total: number): Span | null {
  if (at < 0 || at >= total) return null
  if (kind === 'effect') return { start: Math.max(0, Math.min(at, total - OFFERED)), end: Math.min(total, at + OFFERED) }
  return { start: clips.length === 0 ? 0 : at, end: clips.find(({ start }) => start > at)?.start ?? total }
}

export const SoundTrack = memo(function SoundTrack({
  kind,
  clips,
  silent,
  total,
  scale,
  sizes,
  chosen,
  careful,
  gestures,
}: {
  kind: SoundKind
  clips: SoundClip[]
  /** None of it is heard. */
  silent: boolean
  total: number
  scale: number
  sizes: Sizes
  /** Keys of what is picked. */
  chosen: string
  /** Sounds are only offered while Alt is pressed. */
  careful: boolean
  gestures: Gestures
}) {
  const [ghost, setGhost] = useState<Span | null>(null)
  const { name, adds, icon: Icon } = SOUND_KINDS[kind]
  const height = sizes.block.sound
  const picks = chosen.split(' ')
  const empty = clips.length === 0
  return (
    <div role="group" aria-label={name} className={cx('relative', empty && 'border-y border-dashed border-[rgb(255_50_60/0.35)]')} style={{ height: sizes.track.sound }}>
      <div
        className="absolute inset-0 cursor-pointer"
        onPointerMove={(e) => setGhost(e.pointerType === 'mouse' && e.buttons === 0 && (!careful || e.altKey) ? offered(clips, kind, gestures.timeAt(e.clientX), total) : null)}
        onPointerLeave={() => setGhost(null)}
        onPointerDown={(e) => {
          setGhost(null)
          gestures.pressSound(e, kind)
        }}
      >
        {empty && !ghost && (
          <span aria-hidden className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className={cx(IN_SIGHT, 'flex items-center gap-2 text-[14px] text-[rgb(255_50_60/0.75)]')}>
              <Icon size={16} className="shrink-0" />
              <span className="truncate">{`${careful ? 'Alt + clic' : 'Pulsa aquí'} para añadir ${adds}`}</span>
            </span>
          </span>
        )}
        {ghost && (
          <span aria-hidden className="absolute top-1/2 -translate-y-1/2 flex items-center justify-center rounded-[12px] text-white pointer-events-none" style={{ left: px(ghost.start, scale) + 0.5, width: px(ghost.end - ghost.start, scale) - 1, height, background: `rgb(${TONE.sound})` }}>
            <span className={IN_SIGHT}>
              <Icon size={17} />
            </span>
          </span>
        )}
      </div>
      {clips.map((clip) => (
        <SoundBlock key={clip.id} clip={clip} total={total} scale={scale} height={height} on={picks.includes(pickedKey({ kind, id: clip.id } satisfies PickedSound))} silent={silent} gestures={gestures} />
      ))}
    </div>
  )
})

/** The tracks of what is heard, one under the other from `top` on. */
export function SoundTracks({ doc, tracks, top, ...parts }: { doc: StudioDoc; tracks: ReturnType<typeof soundTracks>; top: number; scale: number; sizes: Sizes; chosen: string; careful: boolean; gestures: Gestures }) {
  const total = filmLength(doc)
  return (
    <div className="absolute inset-x-0" style={{ top }}>
      {tracks.map(({ kind, clips }) => (
        <SoundTrack key={kind} kind={kind} clips={clips} silent={doc.silent.includes(kind)} total={total} {...parts} />
      ))}
    </div>
  )
}
