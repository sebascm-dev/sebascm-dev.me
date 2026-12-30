'use client'

// Right column while the settings are about what is heard: the sounds of the
// studio and one's own, to be listened to and put in the film.

import { memo, type ReactNode } from 'react'
import { IconTrash, IconUpload } from '@tabler/icons-react'
import { EFFECTS, MUSIC, effectSound, isSame, isSound, lengthName, musicSound, type Sound } from '@/lib/mockup'
import css from './studio.module.css'
import { List } from './cards'
import { Heard, ListenButton, useListening } from './Listen'
import { RING, SOUND_FILES, cx, useFilesPicker } from './ui'
import { useStudio } from './useStudio'
import { Wave } from './Wave'

/** The cover of a piece: its three colours, one into the other. */
const cover = ([a, b, c]: readonly [string, string, string]) => `radial-gradient(circle at 22% 18%, ${a}, transparent 62%), radial-gradient(circle at 88% 38%, ${b}, transparent 66%), ${c}`

/** Whether it is the sound of the clip in hand. */
function useInHand(sound: Sound): boolean {
  const { doc, picks } = useStudio()
  const [only, another] = picks
  const clip = only && !another && isSound(only) ? doc.sounds.find(({ id }) => id === only.id) : undefined
  return clip !== undefined && isSame(clip.sound, sound)
}

/** A sound with its picture, that plays it, and a line about it. */
function SoundRow({ sound, about, picture, children }: { sound: Sound; about: string; /** CSS background of what plays it. */ picture: string; children?: ReactNode }) {
  const { track, putSound } = useStudio()
  const on = useInHand(sound)
  return (
    <div className={cx('group/sound relative h-14 flex items-center gap-2.5 overflow-hidden rounded-[8px] bg-[var(--control)] p-1.5 transition-colors hover:bg-[var(--over)]', on && RING)}>
      <button type="button" aria-label={`Poner: ${sound.label}`} aria-pressed={on} title={sound.label} onClick={() => putSound(track, sound)} className="absolute inset-0 rounded-[inherit]" />
      <span className="relative size-11 shrink-0 overflow-hidden rounded-[6px]" style={{ background: picture }}>
        <ListenButton sound={sound} className="absolute inset-0 m-auto size-7 bg-black/35 text-white hover:bg-black/60" size={15} />
      </span>
      <span className="relative min-w-0 flex-1 pointer-events-none">
        <span className="block truncate text-[13px] leading-[17px]">{sound.label}</span>
        <span className="mt-0.5 block truncate text-[11px] leading-[14px] font-normal text-[var(--ink-2)]">{about}</span>
      </span>
      {children}
      <Heard sound={sound} />
    </div>
  )
}

function OwnSounds() {
  const { ownSounds, removeSound } = useStudio()
  if (ownSounds.length === 0) return null
  return (
    <Group title="Tuyos">
      <div className="grid gap-2">
        {ownSounds.map((sound) => (
          <SoundRow key={sound.id} sound={sound} about={lengthName(sound.duration)} picture="#242424">
            <button type="button" title="Quitar de tus audios" aria-label={`Quitar de tus audios: ${sound.label}`} onClick={() => removeSound(sound)} className="relative size-8 shrink-0 grid place-items-center rounded-[6px] text-[var(--ink-2)] opacity-0 transition hover:bg-[var(--active)] hover:text-[#ff5a5a] focus-visible:opacity-100 group-hover/sound:opacity-100 [@media(hover:none)]:opacity-100">
              <IconTrash size={15} />
            </button>
          </SoundRow>
        ))}
      </div>
    </Group>
  )
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="mb-2 text-[14px] leading-[18px] text-[var(--ink-2)]">{title}</h2>
    {children}
  </section>
)

const PIECES = MUSIC.map((music) => ({ sound: musicSound(music), about: `${music.mood} · ${music.bpm} BPM`, picture: cover(music.colors) }))
const GROUPS = EFFECTS.map(({ id, label, sounds }) => ({ id, label, sounds: sounds.map(effectSound) }))

const EffectTile = memo(function EffectTile({ sound }: { sound: Sound }) {
  const { putSound } = useStudio()
  const on = useInHand(sound)
  const listening = useListening(sound) !== null
  return (
    <div className={cx('group/sound relative h-[62px] overflow-hidden rounded-[8px] bg-[var(--control)] transition-colors hover:bg-[var(--over)]', on && RING)}>
      <button type="button" aria-label={`Poner: ${sound.label}`} aria-pressed={on} title={sound.label} onClick={() => putSound('effect', sound)} className="absolute inset-0 grid grid-rows-[1fr_auto] justify-items-center rounded-[inherit] pt-1.5 pb-[7px]">
        <Wave sound={sound} width={78} height={30} color={listening ? '#ff323c' : 'rgba(240, 240, 240, 0.42)'} />
        <span className="max-w-full truncate px-2 text-[11px] leading-[14px]">{sound.label}</span>
      </button>
      <ListenButton sound={sound} size={13} className={cx('absolute right-1 top-1 size-6 bg-[var(--active)] hover:bg-[#3a3a3a] focus-visible:opacity-100 group-hover/sound:opacity-100 [@media(hover:none)]:opacity-100', !listening && 'opacity-0')} />
      <Heard sound={sound} />
    </div>
  )
})

export function SoundGallery() {
  const { track, loadSounds } = useStudio()
  const { input, open } = useFilesPicker(loadSounds, { accept: SOUND_FILES })
  return (
    <>
      {input}
      <List>
        <div className="grid gap-5 pb-2">
          <OwnSounds />
          {track === 'music' ? (
            <Group title="Música">
              <div className="grid gap-2">
                {PIECES.map((piece) => (
                  <SoundRow key={piece.sound.id} {...piece} />
                ))}
              </div>
            </Group>
          ) : (
            GROUPS.map(({ id, label, sounds }) => (
              <Group key={id} title={label}>
                <div className="grid grid-cols-2 gap-2">
                  {sounds.map((sound) => (
                    <EffectTile key={sound.id} sound={sound} />
                  ))}
                </div>
              </Group>
            ))
          )}
        </div>
      </List>
      <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center">
        <button type="button" onClick={open} className={cx(css.edge, 'h-9 px-3.5 flex items-center gap-1.5 rounded-[8px] bg-[var(--control)] text-[14px] shadow-[0_8px_18px_rgba(0,0,0,0.55)] hover:bg-[var(--over)] active:scale-[0.97]')}>
          <IconUpload size={16} />
          Subir audio
        </button>
      </div>
    </>
  )
}
