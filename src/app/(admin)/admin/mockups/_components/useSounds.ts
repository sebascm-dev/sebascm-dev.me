'use client'

// What the studio does with sounds: opens their settings, puts them in the film
// and keeps those of one's own.

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { filmLength, glimpseOfSound, placeSound, scenesOf, silence, soundSpan, soundsOn, timeOf, type Picked, type PickedSound, type Sound, type SoundKind, type StudioDoc } from '@/lib/mockup'
import { toast } from '@/lib/toast'
import { SoundTooLong, readSound } from './media'
import { samplesOf, soundKey } from './soundBank'
import { deleteSound, saveSound } from './storage'
import type { useFilm } from './useFilm'

/** Ms under which a file is taken for an effect: when nothing tells what it is for, and even when it is put with the music. */
const SHORT = { unasked: 8_000, always: 2_000 }

type Options = {
  doc: StudioDoc
  picks: Picked[]
  track: SoundKind
  /** Whether the settings in sight are those of the sounds. */
  open: boolean
  film: Pick<ReturnType<typeof useFilm>, 'clock' | 'speaker' | 'glance' | 'pause'>
  changeDoc: (change: (doc: StudioDoc) => StudioDoc) => void
  /** Opens the settings of a track, with one of its sounds in hand or with none. */
  openTrack: (kind: SoundKind, picked: PickedSound | null) => void
}

export function useSounds({ doc, picks, track, open, film: { clock, speaker, glance, pause }, changeDoc, openTrack }: Options) {
  const [ownSounds, setOwnSounds] = useState<Sound[]>([])
  const [arriving, setArriving] = useState<string | null>(null)
  /** Counts the sounds that have been chosen: only the last one gets to be played. */
  const turn = useRef(0)
  // Sounds take their time to be read, and by then there may be something else on screen.
  const now = useRef({ doc, picks, track, open })
  useLayoutEffect(() => {
    now.current = { doc, picks, track, open }
  })
  const playhead = useCallback(() => timeOf(scenesOf(now.current.doc), clock.get().moment), [clock])

  const openSounds = useCallback(
    (kind: SoundKind = now.current.track, fresh = false) => {
      const { doc } = now.current
      const [clips, total, time] = [soundsOn(doc, kind), filmLength(doc), playhead()]
      const heard = clips.findLast((clip) => time >= clip.start && time < soundSpan(clip, total).end)
      const clip = fresh ? null : (heard ?? (clips.length === 1 ? clips[0] : null))
      openTrack(kind, clip && { kind, id: clip.id })
    },
    [playhead, openTrack],
  )

  const listen = useCallback(
    (sound: Sound, from?: number) => {
      pause()
      speaker.listen(speaker.listening()?.key === soundKey(sound) ? null : sound, from)
    },
    [pause, speaker],
  )

  const putSound = useCallback(
    (kind: SoundKind, sound: Sound) => {
      pause()
      speaker.listen(null)
      const { doc, picks } = now.current
      const [only, another] = picks
      const film = doc.animated ? doc : { ...doc, animated: true }
      const placed = placeSound(silence(film, kind, false), kind, sound, { time: playhead(), inHand: only?.kind === kind && !another ? only.id : null })
      changeDoc(() => placed.doc)
      openTrack(kind, { kind, id: placed.id })

      const own = ++turn.current
      setArriving(soundKey(sound))
      samplesOf(sound)
        .then(() => {
          if (own !== turn.current || clock.get().playing) return
          // Whoever wants things to stay still can hear them all the same.
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) speaker.listen(sound)
          else glance(glimpseOfSound(placed.doc, placed.doc.sounds.find(({ id }) => id === placed.id)!))
        })
        .catch(() => toast.error('No se ha podido abrir ese sonido.'))
        .finally(() => own === turn.current && setArriving(null))
    },
    [pause, speaker, playhead, changeDoc, openTrack, clock, glance],
  )

  const loadSounds = useCallback(
    async (files: File[]) => {
      try {
        const sounds = await Promise.all(files.map(readSound))
        const { open, track } = now.current
        const [first] = sounds
        const kind = first.duration < (open ? SHORT.always : SHORT.unasked) ? 'effect' : open ? track : 'music'
        putSound(kind, first)
        const ids = new Set(sounds.map(({ id }) => id))
        setOwnSounds((all) => [...sounds.filter(({ id }, i) => sounds.findIndex((other) => other.id === id) === i), ...all.filter(({ id }) => !ids.has(id))])
        const kept = await Promise.all(sounds.map((sound, i) => saveSound(sound, files[i]).then(() => true, () => false)))
        if (kept.includes(false)) toast.error('El audio no cabe en este navegador: se perderá al cerrar la página.')
      } catch (error) {
        toast.error(error instanceof SoundTooLong ? 'El audio no puede durar más de 15 minutos.' : 'No se ha podido leer el audio. Prueba con un MP3, un M4A o un WAV.')
      }
    },
    [putSound],
  )

  const removeSound = useCallback(async ({ id }: Sound) => {
    try {
      await deleteSound(id)
      setOwnSounds((all) => all.filter((sound) => sound.id !== id))
    } catch {
      toast.error('No se ha podido eliminar.')
    }
  }, [])

  return { ownSounds, setOwnSounds, arriving, openSounds, listen, putSound, loadSounds, removeSound }
}
