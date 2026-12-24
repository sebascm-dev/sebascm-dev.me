'use client'

// Hears a sound on its own, wherever it is offered.

import { useSyncExternalStore } from 'react'
import { IconLoader2, IconPlayerPlayFilled, IconPlayerStopFilled } from '@tabler/icons-react'
import type { Sound } from '@/lib/mockup'
import css from './studio.module.css'
import { soundKey } from './soundBank'
import type { Listening } from './speaker'
import { cx } from './ui'
import { useStudio } from './useStudio'

/** How a sound is being heard on its own, or null when it is not. */
export function useListening(sound: Sound): Listening | null {
  const { speaker } = useStudio()
  const now = useSyncExternalStore(speaker.subscribe, speaker.listening, speaker.listening)
  return now?.key === soundKey(sound) ? now : null
}

/** Plays a sound, or stops it. */
export function ListenButton({ sound, from, size = 17, className }: { sound: Sound; from?: number; size?: number; className?: string }) {
  const { listen, arriving } = useStudio()
  const now = useListening(sound)
  const waiting = now?.waiting || arriving === soundKey(sound)
  return (
    <button type="button" title={now ? 'Parar' : 'Escuchar'} aria-label={`${now ? 'Parar' : 'Escuchar'}: ${sound.label}`} onClick={() => listen(sound, from)} className={cx('grid place-items-center rounded-full transition active:scale-90', className)}>
      {waiting ? <IconLoader2 size={size} className="animate-spin" /> : now ? <IconPlayerStopFilled size={size} /> : <IconPlayerPlayFilled size={size} />}
    </button>
  )
}

/** Line that grows while a sound is heard, as much as has been heard of it. */
export function Heard({ sound, className }: { sound: Sound; className?: string }) {
  const now = useListening(sound)
  if (!now || now.waiting) return null
  return <span aria-hidden className={cx(css.heard, 'absolute bottom-0 left-0 h-0.5 w-full bg-[var(--sound)]', className)} style={{ animationDuration: `${now.length}ms` }} />
}
