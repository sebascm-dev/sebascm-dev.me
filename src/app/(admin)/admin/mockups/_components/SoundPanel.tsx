'use client'

// Left column while it is about what is heard: how loud each sound of a track
// is, how it comes and how it goes.

import { useMemo } from 'react'
import { IconArrowAutofitWidth, IconPlus } from '@tabler/icons-react'
import { MUSIC, SOUND_TIMES, clockTime, filmLength, isSound, lengthName, momentAt, patchSound, scenesOf, secondsName, soundSpan, soundsOn, type SoundClip, type SoundKind } from '@/lib/mockup'
import css from './studio.module.css'
import { Heard, ListenButton } from './Listen'
import { SOUND_KINDS } from './SoundTracks'
import { Divider, HideDelete, SOUND_FILES, Section, Slider, WideButton, cx, useFilesPicker } from './ui'
import { useClips } from './useClips'
import { useStudio } from './useStudio'
import { Wave } from './Wave'

const ABOUT: Record<SoundKind, string> = { music: 'Banda sonora para todo el vídeo', effect: 'Barridos, clics y pops' }

/** There is nothing on the track yet: the column on the right has what to put on it, besides one's own. */
function Nothing({ kind }: { kind: SoundKind }) {
  const { loadSounds } = useStudio()
  const { input, open } = useFilesPicker(loadSounds, { accept: SOUND_FILES })
  const { name, icon: Icon } = SOUND_KINDS[kind]
  return (
    <div className="h-full min-h-72 grid place-content-center justify-items-center text-center">
      {input}
      <Icon size={27} className="text-[var(--sound)]" />
      <h2 className="mt-2 text-[17px] leading-6">{name}</h2>
      <p className="max-w-40 text-[12.5px] leading-[18px] font-normal text-[var(--ink-2)]">{ABOUT[kind]}</p>
      <button type="button" onClick={open} className="mt-4 h-8 pl-2.5 pr-3.5 flex items-center gap-1 rounded-full bg-[var(--sound)] text-[14px] text-white transition hover:brightness-110 active:scale-[0.97]">
        <IconPlus size={16} />
        Subir
      </button>
    </div>
  )
}

const percent = (value: number) => `${Math.round(value)} %`

/** What the picture of the sound in hand is drawn with. */
const PICTURE = { width: 400, height: 64, fluid: true, className: 'absolute inset-0' }
/** Ms between the places where one's own music can start. That of the studio starts with a bar. */
const STEP = 100

/** Shows a stretch of a picture, from 0 to 1, that goes round from its end to its beginning. */
function only(start: number, end: number): string | undefined {
  if (end - start >= 1) return undefined
  const at = (part: number) => `${(part * 100).toFixed(2)}%`
  const [here, away] = ['#000', 'transparent']
  const [a, b, first, then] = end > 1 ? [end - 1, start, here, away] : [start, end, away, here]
  return `linear-gradient(90deg, ${first} ${at(a)}, ${then} ${at(a)}, ${then} ${at(b)}, ${first} ${at(b)})`
}

/** All of the music in hand, with what is heard of it lit up: a press chooses where it starts. */
function MusicPicture({ clip: { sound, from }, heard, onStart }: { clip: SoundClip; heard: number; onStart: (from: number) => void }) {
  const { id, own, duration } = sound
  const bars = own ? undefined : MUSIC.find((piece) => piece.id === id)?.bars
  const step = bars ? duration / bars : STEP
  return (
    <>
      <Wave sound={sound} {...PICTURE} color="rgb(255 50 60 / 0.3)" />
      <Wave sound={sound} {...PICTURE} color="#ff323c" style={{ maskImage: only(from / duration, (from + heard) / duration) }} />
      <span aria-hidden className="absolute inset-y-1.5 w-[3px] rounded-full bg-[#f0f0f0]" style={{ left: `calc(3px + ${from / duration} * (100% - 9px))` }} />
      <input type="range" title="Elige por dónde empieza" className={css.range} min={0} max={duration - step} step={step} value={from} aria-label="Por dónde empieza" aria-valuetext={clockTime(from)} onChange={(e) => onStart(Math.round(Number(e.target.value)))} />
    </>
  )
}

function ClipSettings({ clip }: { clip: SoundClip }) {
  const { doc, changeDoc } = useStudio()
  const { hidden, toggle, remove } = useClips()
  const { id, kind, sound, from, volume, fadeIn, fadeOut, start, length } = clip
  const music = kind === 'music'
  const total = filmLength(doc)
  const heard = Math.min(total, soundSpan(clip, total).end) - start
  const longest = Math.min(SOUND_TIMES.fade[kind], Math.floor(heard / 10) * 10)
  const change = (patch: Partial<SoundClip>) => changeDoc((d) => patchSound(d, id, patch), `sound:${id}:${Object.keys(patch).join()}`)
  const fade = { min: 0, max: Math.max(10, longest), step: music ? 100 : 10, format: secondsName }
  return (
    <>
      <div>
        <div className={cx(css.slider, 'relative overflow-hidden rounded-[13px] bg-[var(--control)]')} style={{ height: PICTURE.height }}>
          {music ? <MusicPicture clip={clip} heard={heard} onStart={(next) => change({ from: next })} /> : <Wave sound={sound} from={from} length={heard} {...PICTURE} color="#ff323c" />}
          <Heard sound={sound} />
          <span className="absolute inset-0 grid place-items-center pointer-events-none">
            <ListenButton sound={sound} from={from} size={18} className="size-9 bg-[#0e0e0e]/85 pointer-events-auto hover:bg-[#222]" />
          </span>
        </div>
        <div className="mt-2 flex justify-between gap-2 text-[12px] leading-4">
          <h2 className="min-w-0 truncate" title={sound.label}>
            {sound.label}
          </h2>
          <span className="shrink-0 font-normal tabular-nums text-[var(--ink-2)]">{!music ? secondsName(heard) : from > 0 ? `Desde ${clockTime(from)}` : lengthName(sound.duration)}</span>
        </div>
      </div>
      <Section title="Sonido">
        <Slider label="Volumen" min={0} max={100} value={volume} reset={100} format={percent} onChange={(value) => change({ volume: value })} />
        <Slider label="Aparece en" {...fade} value={Math.min(fadeIn, fade.max)} reset={0} onChange={(value) => change({ fadeIn: value })} />
        <Slider label="Se apaga en" {...fade} value={Math.min(fadeOut, fade.max)} reset={music ? Math.min(1_000, fade.max) : 0} onChange={(value) => change({ fadeOut: value })} />
      </Section>
      {music && (start > 0 || length !== null) && (
        <WideButton onClick={() => change({ start: 0, length: null })}>
          <IconArrowAutofitWidth size={17} /> Durante todo el vídeo
        </WideButton>
      )}
      <HideDelete sound hidden={hidden} onHide={toggle} onDelete={remove} />
    </>
  )
}

/** Everything there is on the track, with the one in hand among it. */
function Clips({ clips, inHand }: { clips: SoundClip[]; inHand: string | null }) {
  const { doc, pick, seek } = useStudio()
  const { icon: Icon } = SOUND_KINDS[clips[0].kind]
  return (
    <div className="grid gap-1">
      {clips.map((clip) => {
        const { id, kind, sound, start, hidden } = clip
        return (
          <button
            key={id}
            type="button"
            aria-pressed={id === inHand}
            onClick={() => {
              pick({ kind, id })
              seek(momentAt(scenesOf(doc), start))
            }}
            className={cx('h-9 px-2.5 flex items-center gap-2 rounded-[11px] text-[12px] transition-colors', id === inHand ? 'bg-[var(--active)]' : 'text-[var(--ink-2)] hover:bg-[#222] hover:text-[var(--ink)]', hidden && 'opacity-50')}
          >
            <Icon size={15} className="shrink-0 text-[var(--sound)]" />
            <span className="min-w-0 flex-1 truncate text-left">{sound.label}</span>
            <span className="shrink-0 text-[11px] font-normal tabular-nums text-[var(--ink-3)]">{secondsName(start)}</span>
          </button>
        )
      })}
    </div>
  )
}

export function SoundPanel() {
  const { doc, picks, track } = useStudio()
  const clips = useMemo(() => soundsOn(doc, track), [doc, track])
  const [only] = picks
  const clip = only && isSound(only) ? clips.find(({ id }) => id === only.id) : undefined
  if (clips.length === 0) return <Nothing key={track} kind={track} />
  return (
    <div className="grid grid-cols-1 gap-5">
      {clip && <ClipSettings key={clip.id} clip={clip} />}
      {(!clip || clips.length > 1) && (
        <>
          {clip && <Divider />}
          <Section title="En esta pista">
            <Clips clips={clips} inHand={clip?.id ?? null} />
          </Section>
        </>
      )}
      <p className="px-1 text-[12px] leading-4 font-normal text-[var(--ink-3)]">{track === 'music' ? 'Para cambiar de música a mitad del vídeo, lleva allí el cabezal y elige otra.' : 'Para añadir otro, lleva el cabezal a su sitio y elígelo.'}</p>
    </div>
  )
}
