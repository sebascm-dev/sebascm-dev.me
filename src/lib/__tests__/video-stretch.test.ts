import { describe, it, expect } from 'vitest'
import { stretch } from '../video'

const RATE = 48_000
const tone = (hertz: number, seconds: number) => Float32Array.from({ length: RATE * seconds }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hertz * i) / RATE))

/** Times a second it goes from below zero to above it, away from its ends. */
function pitchOf(sound: Float32Array): number {
  let crossings = 0
  const [from, to] = [Math.round(sound.length * 0.2), Math.round(sound.length * 0.8)]
  for (let i = from; i < to; i++) if (sound[i] < 0 && sound[i + 1] >= 0) crossings++
  return (crossings * RATE) / (to - from)
}
const loudness = (sound: Float32Array) => Math.sqrt(sound.slice(RATE / 10, -RATE / 10).reduce((sum, v) => sum + v * v, 0) / (sound.length - RATE / 5))

describe('a sound at another speed', () => {
  it.each([0.5, 1.5, 2])('lasts what it should at %s×, and is as high and as loud', (speed) => {
    const [sound] = stretch([tone(330, 2)], speed, RATE)
    expect(sound.length).toBe(Math.round((2 * RATE) / speed))
    expect(Math.abs(pitchOf(sound) - 330)).toBeLessThan(6)
    expect(loudness(sound)).toBeCloseTo(0.5 / Math.SQRT2, 1)
  })

  it('has something that happens at a moment happen when it should', () => {
    const quiet = new Float32Array(2 * RATE)
    quiet.set(tone(800, 1).subarray(0, 2_400), RATE)
    const [sound] = stretch([quiet], 2, RATE)
    const first = sound.findIndex((v) => Math.abs(v) > 0.1)
    expect(Math.abs(first / RATE - 0.5)).toBeLessThan(0.03)
  })

  it('is the same one at its own', () => {
    const sound = tone(440, 1)
    expect(stretch([sound, sound], 1, RATE)).toEqual([sound, sound])
  })
})
