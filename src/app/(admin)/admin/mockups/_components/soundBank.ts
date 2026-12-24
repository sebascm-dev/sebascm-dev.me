'use client'

// What every sound is made of. Those of the studio are played by itself the
// first time they are needed, and one's own come from their files.

import { useEffect, useSyncExternalStore } from 'react'
import type { Sound } from '@/lib/mockup'
import { fileOf } from './files'

const RATE = 44_100
/** Samples kept at hand between all the sounds: some 160 MB. */
const ROOM = 40_000_000

/** Tells a sound from any other. */
export const soundKey = ({ id, own }: Sound): string => `${own ? 'own' : 'studio'}:${id}`

export const decode = async (file: Blob): Promise<AudioBuffer> => new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer())

async function read({ id, own }: Sound): Promise<AudioBuffer> {
  if (!own) return (await import('./makeSound')).makeSound(id)
  const file = await fileOf(id)
  if (!file) throw new Error('the file is gone')
  return decode(file)
}

/** Whoever waits for a sound is about to play it: what takes the page some time is done before. */
async function load(sound: Sound): Promise<AudioBuffer> {
  const buffer = await read(sound)
  const key = soundKey(sound)
  if (!outlines.has(key)) {
    outlines.set(key, outlineOf(buffer))
    for (const listener of listeners) listener()
  }
  return buffer
}

/** The ones used last, at the end. */
const bank = new Map<string, { samples: Promise<AudioBuffer>; size: number }>()

function makeRoom(newest: string) {
  let taken = [...bank.values()].reduce((sum, { size }) => sum + size, 0)
  for (const [key, { size }] of bank) {
    if (taken <= ROOM) return
    if (key === newest || size === 0) continue
    bank.delete(key)
    taken -= size
  }
}

export function samplesOf(sound: Sound): Promise<AudioBuffer> {
  const key = soundKey(sound)
  const known = bank.get(key)
  if (known) {
    bank.delete(key)
    bank.set(key, known)
    return known.samples
  }
  const entry = { samples: load(sound), size: 0 }
  bank.set(key, entry)
  entry.samples.then(
    ({ length, numberOfChannels }) => {
      entry.size = length * numberOfChannels
      makeRoom(key)
    },
    // The next time it may be there.
    () => bank.delete(key),
  )
  return entry.samples
}

// ─── What it looks like ─────────────────────────────────────────────────────

/** Points of an outline for each second of sound. */
export const FINE = 400

/** How far each moment of a sound goes, from 0 to 1. */
export type Outline = Float32Array

const outlines = new Map<string, Outline>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function outlineOf(buffer: AudioBuffer): Outline {
  const outline = new Float32Array(Math.ceil(buffer.duration * FINE))
  const each = buffer.sampleRate / FINE
  let peak = 0
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel)
    for (let point = 0; point < outline.length; point++) {
      let most = outline[point]
      const end = Math.min(data.length, Math.round((point + 1) * each))
      for (let i = Math.round(point * each); i < end; i++) most = Math.max(most, Math.abs(data[i]))
      outline[point] = most
      peak = Math.max(peak, most)
    }
  }
  return outline.map((v) => v / (peak || 1))
}

/** The outline of a sound, or null until it is known. */
export function useOutline(sound: Sound): Outline | null {
  const key = soundKey(sound)
  const { id, own } = sound
  useEffect(() => {
    if (!outlines.has(key)) samplesOf({ id, own, label: '', duration: 0 }).catch(() => {})
  }, [key, id, own])
  const read = () => outlines.get(key) ?? null
  return useSyncExternalStore(subscribe, read, read)
}
