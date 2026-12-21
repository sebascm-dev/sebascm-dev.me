// Sintetizador ligero de clic mecánico / máquina de escribir con Web Audio API.
// Sin archivos de audio externos: latencia ~0 ms y seguro si el navegador bloquea o no tiene AudioContext.

let audioCtx: AudioContext | null = null
let noiseBuffer: AudioBuffer | null = null

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AudioCtx =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return null
  if (!audioCtx) audioCtx = new AudioCtx()
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

/** Buffer corto de ruido blanco reutilizable para el chasquido táctil del interruptor */
function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer
  const length = Math.floor(ctx.sampleRate * 0.04)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1
  }
  noiseBuffer = buffer
  return buffer
}

interface ClickProfile {
  /** Frecuencia central del chasquido de la tecla (Hz) */
  clickFreq: number
  /** Frecuencia inicial del golpe grave de la carcasa (Hz) */
  thockFreq: number
  /** Volumen relativo (0..1) */
  gain: number
  /** Duración del chasquido (s) */
  decay: number
}

function triggerClick(profile: ClickProfile) {
  try {
    const ctx = getContext()
    if (!ctx) return

    const now = ctx.currentTime
    // Pequeña variación aleatoria por pulsación para que escribir rápido suene orgánico
    const pitchJitter = 0.92 + Math.random() * 0.16
    const gainJitter = 0.9 + Math.random() * 0.2
    const level = profile.gain * gainJitter

    // 1. Chasquido nítido del switch (ruido filtrado paso banda + caída exponencial rápida)
    const noise = ctx.createBufferSource()
    noise.buffer = getNoiseBuffer(ctx)

    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(profile.clickFreq * pitchJitter, now)
    filter.Q.setValueAtTime(1.8, now)

    const noiseGain = ctx.createGain()
    noiseGain.gain.setValueAtTime(level, now)
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + profile.decay)

    noise.connect(filter)
    filter.connect(noiseGain)
    noiseGain.connect(ctx.destination)
    noise.start(now)
    noise.stop(now + profile.decay + 0.005)

    // 2. Golpe cálido del fondo de la tecla ("thock")
    const body = ctx.createOscillator()
    body.type = 'triangle'
    body.frequency.setValueAtTime(profile.thockFreq * pitchJitter, now)
    body.frequency.exponentialRampToValueAtTime(62, now + 0.028)

    const bodyGain = ctx.createGain()
    bodyGain.gain.setValueAtTime(level * 0.55, now)
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032)

    body.connect(bodyGain)
    bodyGain.connect(ctx.destination)
    body.start(now)
    body.stop(now + 0.036)
  } catch {
    // Nunca romper el flujo del login si el entorno restringe Web Audio
  }
}

/** Clic estándar al escribir un carácter */
export function playKeyClick() {
  triggerClick({ clickFreq: 3100, thockFreq: 185, gain: 0.2, decay: 0.018 })
}

/** Clic ligeramente más grave al borrar o volver atrás */
export function playBackspaceClick() {
  triggerClick({ clickFreq: 2200, thockFreq: 135, gain: 0.16, decay: 0.02 })
}

/** Golpe más firme y grave al pulsar Intro */
export function playEnterClick() {
  triggerClick({ clickFreq: 2600, thockFreq: 120, gain: 0.25, decay: 0.028 })
}
