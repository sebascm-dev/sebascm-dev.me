// El plano secuencia de una ficha: por dónde vuela la cámara sobre el valle y en qué momento pasa cada cosa. El
// tiempo `t` se mide en pantallas de scroll desde que la escena se queda fija. Las posiciones, en píxeles de arte; se
// avanza hacia arriba, que es hacia el horizonte cuando la cámara se inclina. Módulo puro.

import { STOP_SIZE } from '@/lib/project-plot'
import type { StopShape } from '@/lib/project-stops'

/** De una captura a la siguiente. La senda serpentea y cada captura queda en el hueco de una curva */
export const STEP = 320
/** Cada dos capturas el terreno se repite */
export const PERIOD = STEP * 2
/** Lo que se aparta la senda hacia cada lado; igual que en make-plot-closeups */
const BEND = 52
const SIDE = 92

export const trailX = (y: number) => BEND * Math.cos((y / STEP) * Math.PI)

export interface Shot {
  x: number
  y: number
  width: number
  height: number
  scene: number
  /** Principio y final del rato que la cámara pasa con ella */
  from: number
  to: number
}

export interface Flight {
  shots: Shot[]
  /** Cuándo está cada texto en pantalla */
  scenes: { from: number; to: number; hasWords: boolean }[]
  end: number
}

const OPENING = 1.15
const CLOSING = 1.2
const HOLD = 0.62
const TRAVEL = 0.95
/** Entre dos capturas del mismo texto el paseo es más corto */
const STROLL = 0.6

export function planFlight(scenes: { shapes: StopShape[]; hasWords: boolean }[]): Flight {
  const shots: Shot[] = []
  let t = OPENING - TRAVEL
  const spans = scenes.map(({ shapes, hasWords }, scene) => {
    shapes.forEach((shape, i) => {
      const at = shots.length
      const from = t + (i === 0 ? TRAVEL : STROLL)
      t = from + HOLD
      shots.push({ x: at % 2 ? SIDE : -SIDE, y: 0 - at * STEP, ...STOP_SIZE[shape], scene, from, to: t })
    })
    const own = shots.filter((shot) => shot.scene === scene)
    return { from: own[0].from, to: own.at(-1)!.to, hasWords }
  })
  return { shots, scenes: spans, end: t + CLOSING }
}

export interface Pose {
  /** Punto del suelo al que mira */
  x: number
  y: number
  /** Dónde cae ese punto en la pantalla, de 0 a 1 */
  ax: number
  ay: number
  /** 1 es el tamaño del paisaje de la página */
  zoom: number
  /** Grados: inclinación hacia el horizonte y giro */
  pitch: number
  roll: number
}

export interface View {
  width: number
  height: number
  /** Lo que ocupa un píxel de arte en la página */
  px: number
  /** Dónde cae la senda de la página, de 0 a 1: el vuelo empieza y acaba encajado con ella */
  path: number
}

/** Cómo se mueve la cámara mientras enseña una captura: nunca se queda quieta del todo */
const HOLDS: [Partial<Pose>, Partial<Pose>][] = [
  [{ pitch: 20, roll: -5, zoom: 0.9 }, { pitch: 3, roll: 1, zoom: 1 }],
  [{ pitch: 7, roll: 6, zoom: 1.08 }, { pitch: 9, roll: -2.5, zoom: 0.96 }],
  [{ pitch: 30, roll: 1, zoom: 0.88 }, { pitch: 2, roll: -1, zoom: 1.02 }],
  [{ pitch: 8, roll: -8, zoom: 0.94 }, { pitch: 5, roll: 2.5, zoom: 1.03 }],
]

/** Cómo va de una a otra: grúa, vuelo rasante y espiral. `low` es el aumento respecto a la vista de dron */
const TRAVELS = [
  { zoom: 1.45, pitch: 47, roll: 10 },
  { zoom: 3.4, pitch: 60, roll: 5 },
  { zoom: 1.9, pitch: 28, roll: 30 },
]

const isNarrow = ({ width }: View) => width < 1024
const mix = (a: number, b: number, k: number) => a + (b - a) * k

export interface Key extends Pose {
  t: number
}

export function flightKeys({ shots, scenes, end }: Flight, view: View): Key[] {
  const { height, px, path } = view
  const narrow = isNarrow(view)
  /** Vista de dron: caben tres capturas a lo alto */
  const aerial = height / (px * 640)
  const ground = (y: number): Pose => ({ x: trailX(y), y, ax: path, ay: 0.5, zoom: 1, pitch: 0, roll: 0 })
  const [first, last] = [shots[0], shots[shots.length - 1]]
  const reach = Math.min(shots.length - 1, 2) * STEP
  const keys: Key[] = [
    { t: -1, ...ground(first.y + STEP) },
    { t: -0.55, ...ground(first.y + STEP) },
    { t: 0.42, x: 0, y: first.y - reach / 2, ax: 0.5, ay: 0.56, zoom: aerial, pitch: 44, roll: -9 },
  ]

  shots.forEach((shot, i) => {
    const before = shots[i - 1]
    if (before) {
      const isSame = before.scene === shot.scene
      const move = TRAVELS[shot.scene % TRAVELS.length]
      const y = (before.y + shot.y) / 2
      const lean = shot.x > before.x ? 1 : -1
      const fit = Math.min(fitZoom(before, view), fitZoom(shot, view))
      keys.push({
        t: (before.to + shot.from) / 2,
        x: trailX(y), y,
        ax: isSame ? frame(shot, scenes, narrow).ax : 0.5,
        ay: isSame ? frame(shot, scenes, narrow).ay : 0.56,
        ...(isSame ? { zoom: fit * 0.72, pitch: 26, roll: lean * 5 } : { zoom: aerial * move.zoom, pitch: move.pitch, roll: lean * move.roll }),
      })
    }
    const zoom = fitZoom(shot, view)
    const isTall = shot.height > shot.width
    const [start, stop] = HOLDS[i % HOLDS.length]
    const at = { x: shot.x, ...frame(shot, scenes, narrow) }
    // Las de móvil se recorren de arriba abajo
    keys.push({ t: shot.from, ...at, y: shot.y - (isTall ? 12 : 0), pitch: start.pitch!, roll: start.roll!, zoom: zoom * start.zoom! })
    keys.push({ t: mix(shot.from, shot.to, 0.55), ...at, y: shot.y, pitch: mix(start.pitch!, stop.pitch!, 0.8), roll: mix(start.roll!, stop.roll!, 0.8), zoom: zoom * mix(start.zoom!, stop.zoom!, 0.8) })
    keys.push({ t: shot.to, ...at, y: shot.y + (isTall ? 4 : 0), pitch: stop.pitch!, roll: stop.roll!, zoom: zoom * stop.zoom! })
  })

  keys.push(
    { t: end - 0.62, x: 0, y: last.y + reach / 2 - STEP * 0.4, ax: 0.5, ay: 0.56, zoom: aerial * 1.1, pitch: 42, roll: 8 },
    { t: end + 0.35, ...ground(last.y - STEP) },
    { t: end + 1, ...ground(last.y - STEP) },
  )
  return keys
}

/** A qué lado queda la captura: el texto va al otro, y en pantallas estrechas, debajo */
function frame(shot: Shot, scenes: Flight['scenes'], narrow: boolean) {
  if (narrow) return { ax: 0.5, ay: scenes[shot.scene].hasWords ? 0.3 : 0.5 }
  return { ax: !scenes[shot.scene].hasWords ? 0.5 : shot.scene % 2 ? 0.735 : 0.265, ay: 0.5 }
}

/** Lo que hay que acercarse para que la captura llene su parte de la pantalla */
function fitZoom(shot: Shot, view: View) {
  const [w, h] = isNarrow(view) ? [0.84, 0.44] : [0.41, 0.7]
  return Math.min((w * view.width) / (shot.width * view.px), (h * view.height) / (shot.height * view.px))
}

/** Curva suave que pasa por todos los puntos sin pasarse de largo (Fritsch-Carlson) */
export function curve(ts: number[], values: number[]): (t: number) => number {
  const slopes = ts.slice(1).map((t, i) => (values[i + 1] - values[i]) / (t - ts[i]))
  const tangents = values.map((_, i) => {
    const [a, b] = [slopes[i - 1], slopes[i]]
    if (a === undefined || b === undefined || a * b <= 0) return 0
    return (2 * a * b) / (a + b)
  })
  return (t) => {
    if (t <= ts[0]) return values[0]
    const i = ts.findIndex((next) => next > t) - 1
    if (i < 0) return values[values.length - 1]
    const span = ts[i + 1] - ts[i]
    const k = (t - ts[i]) / span
    const [k2, k3] = [k * k, k * k * k]
    return (2 * k3 - 3 * k2 + 1) * values[i] + (k3 - 2 * k2 + k) * span * tangents[i] + (3 * k2 - 2 * k3) * values[i + 1] + (k3 - k2) * span * tangents[i + 1]
  }
}

/** La cámara en cada momento. El aumento va en logaritmo: así acercarse y alejarse se sienten igual de rápidos */
export function camera(keys: Key[]): (t: number) => Pose {
  const ts = keys.map(({ t }) => t)
  const track = (name: keyof Pose) => curve(ts, keys.map((key) => (name === 'zoom' ? Math.log(key.zoom) : key[name])))
  const [x, y, ax, ay, zoom, pitch, roll] = (['x', 'y', 'ax', 'ay', 'zoom', 'pitch', 'roll'] as const).map(track)
  return (t) => ({ x: x(t), y: y(t), ax: ax(t), ay: ay(t), zoom: Math.exp(zoom(t)), pitch: pitch(t), roll: roll(t) })
}

/** Por dónde va el guía: abre camino por la senda y espera junto a cada captura */
export function guidePath({ shots, end }: Flight): (t: number) => { x: number; y: number } {
  // Al pie de la captura, en la esquina que da a la senda
  const side = (shot: Shot) => shot.x - Math.sign(shot.x) * (shot.width / 2 - 6)
  const foot = (shot: Shot) => shot.y + shot.height / 2 + 26
  const stops = shots.flatMap((shot) => [
    { t: shot.from - 0.12, x: side(shot), y: foot(shot) },
    { t: shot.to - 0.04, x: side(shot), y: foot(shot) },
  ])
  const [start, finish] = [shots[0].y + STEP, shots[shots.length - 1].y - STEP]
  const along = curve([-0.8, ...stops.map(({ t }) => t), end + 0.3], [start, ...stops.map(({ y }) => y), finish])
  /** Cuánto se aparta de la senda, y hasta dónde */
  return (t) => {
    const y = along(t)
    const shot = shots.reduce((a, b) => (Math.abs(foot(b) - y) < Math.abs(foot(a) - y) ? b : a))
    const near = Math.max(0, 1 - Math.max(0, Math.abs(y - foot(shot)) - 4) / 60)
    return { x: mix(trailX(y), side(shot), near * near * (3 - 2 * near)), y }
  }
}

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
/** De 0 a 1 entre dos momentos, con arranque y frenada suaves */
export function ramp(t: number, from: number, to: number) {
  const k = clamp((t - from) / (to - from))
  return k * k * (3 - 2 * k)
}
/** Lo que se ve una escena: 0 fuera, 1 dentro */
export const presence = (t: number, from: number, to: number, fade = 0.2) => Math.min(ramp(t, from - fade, from + 0.06), 1 - ramp(t, to - 0.02, to + fade))
