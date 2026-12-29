// El plano secuencia de una ficha: por dónde vuela la cámara sobre el valle y en qué momento pasa cada cosa. Sale de
// la portada, tal como la deja la bajada desde el Hero, y sigue la senda hacia abajo, igual que el scroll. El tiempo
// `t` se mide en pantallas de scroll; las posiciones, en píxeles de arte. Módulo puro.

import { STOP_SIZE } from '@/lib/project-plot'
import type { SceneKind, Side, StopShape } from '@/lib/project-stops'

/** De una parada a la siguiente. La senda serpentea y cada captura queda en el hueco de una curva */
export const STEP = 320
/** Cada dos paradas el terreno se repite */
export const PERIOD = STEP * 2
/** Centro de la portada: su claro acaba justo donde la senda pasa por debajo */
export const HOME_Y = -160
/** Lo que se aparta la senda hacia cada lado; igual que en make-plot-closeups */
const BEND = 52
const SIDE = 92

export const trailX = (y: number) => BEND * Math.cos((y / STEP) * Math.PI)

/** El guía y la primera curva salen del mismo punto bajo el cartel. */
export const entranceX = (y: number) => trailX(y) * ramp(y, 48, 138)

export interface ScenePlan {
  kind: SceneKind
  shapes: StopShape[]
  hasWords: boolean
  /** Dónde va el texto; la captura, al otro lado */
  side: Side
}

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
  /** Cuándo está cada texto en pantalla, y a qué altura del valle */
  scenes: { kind: SceneKind; from: number; to: number; hasWords: boolean; side: Side; y: number }[]
  end: number
}

/** Lo que dura la portada con su primer texto, y con cada uno de los siguientes */
const OPENING = 0.42
const HOLD = 0.62
const TRAVEL = 1.12
/** Entre dos capturas del mismo texto el paseo es más corto */
const STROLL = 0.86
/** La vuelta que se da a la portada de un texto a otro */
const TURN = 0.4
const CLOSING = 0.3

/** `reads`: pantallas de más que pide cada texto por no caber entero */
export function planFlight(plan: ScenePlan[], reads: number[] = []): Flight {
  const shots: Shot[] = []
  let [t, slot] = [0, 0]
  const scenes = plan.map(({ kind, shapes, hasWords, side }, scene) => {
    const read = Number.isFinite(reads[scene]) ? Math.max(0, reads[scene]) : 0
    const start = scene === 0 ? 0 : t + (kind === 'home' ? TURN : slot === 0 ? 1.55 : TRAVEL)
    if (kind !== 'shots') {
      if (kind === 'view') slot++
      t = start + (scene === 0 ? OPENING : HOLD) + read
      return { kind, from: start, to: t, hasWords, side, y: kind === 'home' ? HOME_Y : slot * STEP }
    }
    t = start - STROLL
    for (const shape of shapes) {
      slot++
      const from = t + STROLL
      t = from + HOLD + read / shapes.length
      shots.push({ x: slot % 2 ? SIDE : -SIDE, y: slot * STEP, ...STOP_SIZE[shape], scene, from, to: t })
    }
    return { kind, from: start, to: t, hasWords, side, y: slot * STEP }
  })
  return { shots, scenes, end: t + CLOSING }
}

/** Conserva el apartado y su avance al cambiar el alto del visor. */
export function preserveFlightProgress(previous: Flight, next: Flight, progress: number) {
  const edges = ({ scenes, end }: Flight) => [...scenes.flatMap(({ from, to }) => [from, to]), end + 0.6]
  const before = edges(previous)
  const after = edges(next)
  const index = before.findIndex((value) => value > progress)
  if (index <= 0) return index === 0 ? 0 : next.end + 0.6
  const ratio = (progress - before[index - 1]) / (before[index] - before[index - 1])
  return mix(after[index - 1], after[index], ratio)
}

export interface Pose {
  /** Punto del suelo al que mira */
  x: number
  y: number
  /** Dónde cae ese punto en la pantalla, de 0 a 1 */
  ax: number
  ay: number
  /** 1 es el tamaño con el que se llega del Hero */
  zoom: number
  /** Grados: inclinación hacia el horizonte y giro */
  pitch: number
  roll: number
}

export interface View {
  width: number
  height: number
  /** Lo que ocupa un píxel de arte con aumento 1 */
  px: number
  /** Dónde cae el centro de la portada al llegar, de 0 a 1 */
  home: { ax: number; ay: number }
}

/** Cómo se mueve la cámara mientras enseña una captura: nunca se queda quieta del todo */
const HOLDS: [Turn, Turn][] = [
  [{ pitch: 12, roll: -2, zoom: 0.93 }, { pitch: 5, roll: 1, zoom: 1 }],
  [{ pitch: 10, roll: 2, zoom: 0.94 }, { pitch: 6, roll: -1, zoom: 1 }],
]
const HOME_HOLDS: [Turn, Turn][] = [
  [{ pitch: 0, roll: 0, zoom: 1 }, { pitch: 6, roll: -1, zoom: 0.99 }],
  [{ pitch: 8, roll: -1.5, zoom: 0.98 }, { pitch: 10, roll: 0, zoom: 0.96 }],
  [{ pitch: 11, roll: 1, zoom: 0.95 }, { pitch: 15, roll: 1.5, zoom: 0.89 }],
]
const VIEW_HOLD: [Turn, Turn] = [
  { pitch: 23, roll: -2, zoom: 1.65 }, { pitch: 21, roll: 2, zoom: 1.65 },
]
type Turn = Pick<Pose, 'pitch' | 'roll' | 'zoom'>

const isNarrow = ({ width, height }: View) => width < 640 || (width < 1024 && width <= height)
const mix = (a: number, b: number, k: number) => a + (b - a) * k

export interface Key extends Pose {
  t: number
}

export function flightKeys({ shots, scenes, end }: Flight, view: View): Key[] {
  /** Vista de dron: caben dos paradas a lo alto */
  const aerial = view.height / (view.px * PERIOD)
  const keys: Key[] = []
  /** Lo que pasa en cada parada, en orden; entre dos, la cámara levanta el vuelo */
  let last: { y: number; scene: number; to: number } | null = null
  const hold = (scene: number, { x, y, from, to }: { x: number; y: number; from: number; to: number }, [start, stop]: [Turn, Turn], zoom: number, sag = 0) => {
    const { kind } = scenes[scene]
    const at = { x, ...frame(scenes[scene], view) }
    if (last && kind !== 'home') {
      const isSame = last.scene === scene
      const through = kind === 'view' || scenes[last.scene].kind === 'view'
      const departure = scenes[last.scene].kind === 'home'
      const middle = (last.y + y) / 2
      const lean = x < 0 ? -1 : 1
      const previous = keys[keys.length - 1]
      const cruise = Math.min(previous.zoom, zoom * start.zoom)
      const altitude = Math.min(aerial * 1.58, cruise * (through ? 1 : 0.84))
      keys.push({
        t: (last.to + from) / 2,
        x: departure ? entranceX(middle) : trailX(middle) * 0.45, y: middle,
        ax: mix(previous.ax, at.ax, 0.5), ay: mix(previous.ay, at.ay, 0.5),
        zoom: isSame ? Math.min(cruise * 0.78, aerial * 1.9) : altitude,
        pitch: through ? 24 : departure ? 26 : 20, roll: lean * 3,
      })
    }
    const pose = (t: number, k: number, drop: number): Key => ({ t, ...at, y: y + drop, pitch: mix(start.pitch, stop.pitch, k), roll: mix(start.roll, stop.roll, k), zoom: zoom * mix(start.zoom, stop.zoom, k) })
    // Las de móvil se recorren de arriba abajo
    keys.push(pose(from, 0, -sag), pose(mix(from, to, 0.55), kind === 'shots' ? 0.8 : 0.6, 0), pose(to, 1, kind === 'view' ? sag : sag / 3))
    last = { y, scene, to }
  }

  let homes = 0
  scenes.forEach((scene, i) => {
    if (scene.kind === 'home') hold(i, { x: 0, y: HOME_Y, from: scene.from, to: scene.to }, HOME_HOLDS[homes === 0 ? homes++ : 1 + ((homes++ - 1) % 2)], 1)
    else if (scene.kind === 'view') hold(i, { x: trailX(scene.y) * 0.3, ...scene }, VIEW_HOLD, aerial, 58)
    else shots.forEach((shot, n) => shot.scene === i && hold(i, shot, HOLDS[n % HOLDS.length], fitZoom(shot, view), shot.height > shot.width ? 12 : 0))
  })
  // Al final sigue bajando un poco, sin despedirse
  const final = keys[keys.length - 1]
  return [...keys, { ...final, t: end + 0.6, y: final.y + 26, pitch: final.pitch + 5 }]
}

/** Dónde queda en la pantalla lo que se enseña: el texto va al otro lado, y en pantallas estrechas, debajo */
function frame({ kind, hasWords, side }: Flight['scenes'][number], view: View) {
  if (kind === 'home') return view.home
  if (isNarrow(view)) return { ax: 0.5, ay: hasWords ? 0.3 : 0.5 }
  return { ax: !hasWords ? 0.5 : side === 'left' ? 0.735 : 0.265, ay: 0.5 }
}

/** Lo que hay que acercarse para que la captura llene su parte de la pantalla */
export function fitZoom(shot: Pick<Shot, 'width' | 'height'>, view: View) {
  const [w, h] = isNarrow(view) ? [0.84, 0.44] : [0.43, 0.72]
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

/** Por dónde va el guía: espera al pie de la portada, abre camino por la senda y para junto a cada captura */
export function guidePath({ shots, scenes, end }: Flight): (t: number) => { x: number; y: number } {
  const homes = scenes.filter(({ kind }) => kind === 'home')
  const door = HOME_Y + 134
  const rests = [
    { from: -1, to: homes[homes.length - 1].to, x: 0, y: door },
    // Al pie de la captura, en la esquina que da a la senda
    ...shots.map(({ x, y, width, height, from, to }) => ({ from: from - 0.12, to: to - 0.04, x: x - Math.sign(x) * (width / 2 - 6), y: y + height / 2 + 26 })),
    ...scenes.filter(({ kind }) => kind === 'view').map(({ from, to, y }) => ({ from: from - 0.12, to, x: trailX(y), y })),
  ].sort((a, b) => a.from - b.from)
  const along = curve(rests.flatMap(({ from, to }) => [from, to]).concat(end + 1), rests.flatMap(({ y }) => [y, y]).concat(rests[rests.length - 1].y))
  return (t) => {
    const y = along(t)
    const rest = rests.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a))
    // Dentro del claro la senda sale del centro
    const path = entranceX(y)
    const near = Math.max(0, 1 - Math.max(0, Math.abs(y - rest.y) - 4) / 60)
    return { x: mix(path, rest.x, near * near * (3 - 2 * near)), y }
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
