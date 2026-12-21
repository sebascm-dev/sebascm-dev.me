import { afterEach, describe, expect, it, vi } from 'vitest'
import { playBackspaceClick, playEnterClick, playKeyClick } from '../sound'

describe('login mechanical click sound', () => {
  const originalAudioContext = window.AudioContext

  afterEach(() => {
    window.AudioContext = originalAudioContext
  })

  it('fails silently when Web Audio API is unavailable', () => {
    // @ts-expect-error simulating environment without AudioContext
    delete window.AudioContext
    expect(() => {
      playKeyClick()
      playBackspaceClick()
      playEnterClick()
    }).not.toThrow()
  })

  it('synthesizes layered noise and body click when AudioContext is available', () => {
    const startNoise = vi.fn()
    const stopNoise = vi.fn()
    const startOsc = vi.fn()
    const stopOsc = vi.fn()
    const connect = vi.fn()

    class MockAudioContext {
      state = 'running'
      currentTime = 1
      sampleRate = 44100
      destination = {}
      resume = vi.fn().mockResolvedValue(undefined)
      createBuffer = vi.fn((_c: number, length: number) => ({
        sampleRate: 44100,
        getChannelData: () => new Float32Array(length),
      }))
      createBufferSource = vi.fn(() => ({ buffer: null, connect, start: startNoise, stop: stopNoise }))
      createBiquadFilter = vi.fn(() => ({
        type: 'bandpass',
        frequency: { setValueAtTime: vi.fn() },
        Q: { setValueAtTime: vi.fn() },
        connect,
      }))
      createGain = vi.fn(() => ({
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect,
      }))
      createOscillator = vi.fn(() => ({
        type: 'triangle',
        frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect,
        start: startOsc,
        stop: stopOsc,
      }))
    }

    window.AudioContext = MockAudioContext as unknown as typeof AudioContext

    playKeyClick()
    playBackspaceClick()
    playEnterClick()

    expect(startNoise).toHaveBeenCalledTimes(3)
    expect(stopNoise).toHaveBeenCalledTimes(3)
    expect(startOsc).toHaveBeenCalledTimes(3)
    expect(stopOsc).toHaveBeenCalledTimes(3)
  })
})
