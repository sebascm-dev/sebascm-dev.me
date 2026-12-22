// Síntesis ligera de «cuac» por Web Audio API (0 KB de archivos de audio, solo al hacer clic en el pato).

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

    // Filtro paso banda nasal característico del pato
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
