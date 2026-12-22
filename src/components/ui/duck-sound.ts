// Síntesis ligera por Web Audio API (0 KB de archivos de audio):
// «cuac» nasal, picoteo/relleno de semillas y crujido suave de hojas al rozar un arbusto.

let sharedAudioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor()
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
}

/** Reproduce un «cuac» corto y simpático con dos formantes nasales */
export function playDuckQuack(): void {
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime
  const bursts = [0, 0.145]

  for (const offset of bursts) {
    const t0 = now + offset
    const dur = 0.115

    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(340 + offset * 120, t0)
    osc.frequency.exponentialRampToValueAtTime(245, t0 + dur)

    const bandpass = ctx.createBiquadFilter()
    bandpass.type = 'bandpass'
    bandpass.frequency.setValueAtTime(1150, t0)
    bandpass.frequency.exponentialRampToValueAtTime(760, t0 + dur)
    bandpass.Q.value = 3.2

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.linearRampToValueAtTime(0.055, t0 + 0.018)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)

    osc.connect(bandpass)
    bandpass.connect(gain)
    gain.connect(ctx.destination)

    osc.start(t0)
    osc.stop(t0 + dur + 0.01)
  }
}

/** Pequeño sonido de semillas/picoteo en madera al tocar o rellenar el comedero */
export function playSeedRattle(): void {
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime
  const taps = [0, 0.045, 0.095]

  for (let i = 0; i < taps.length; i++) {
    const t0 = now + taps[i]
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(920 + i * 170, t0)
    osc.frequency.exponentialRampToValueAtTime(460, t0 + 0.038)

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.linearRampToValueAtTime(0.028, t0 + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.start(t0)
    osc.stop(t0 + 0.045)
  }
}

/** Crujido suave y breve de hojas cuando se agita un arbusto */
export function playBushRustle(): void {
  const ctx = getAudioContext()
  if (!ctx) return

  const sampleRate = ctx.sampleRate
  const len = Math.floor(sampleRate * 0.11)
  const buffer = ctx.createBuffer(1, len, sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < len; i++) {
    const env = Math.sin((i / len) * Math.PI)
    data[i] = (Math.random() * 2 - 1) * env
  }

  const src = ctx.createBufferSource()
  src.buffer = buffer

  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 1900
  filter.Q.value = 1.4

  const gain = ctx.createGain()
  gain.gain.value = 0.026

  src.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  src.start()
}
