// El viento es uno solo para toda la escena: aquí se decide cuándo sopla y se pinta con él la hierba de
// todas las capas, con un único reloj. Quien quiera moverse con cada ráfaga, se apunta con `onGust`.

import { sceneLight } from './ambience'
import { afterPaint } from './gl-program'
import { createGrassField, type GrassField, type GrassPlot } from './grass-field'
import type { GroundBox } from './ground'
import { RIVER_PIXEL } from './river-geometry'
import { cancelSceneFrame, sceneFrame } from './scene-clock'
import { isSceneCovered, sceneReady } from './scene-ready'
import { sceneSky } from './scene-sky'
import { windClock } from './wind-clock'

/** El suelo va debajo del prado y de las pozas; la hierba de estos, encima de ellos */
export type GrassLayer = 'ground' | 'meadow'

/** Tope a 60 fps para que tanto la brisa como las ráfagas fluyan a la par que el resto de la escena */
const WIND_FRAME_MS = 1000 / 60
/** Lo que tarda en brotar la hierba de una parcela nueva, en segundos */
const SPROUT_SECONDS = 0.9
/** Filas de más que se pintan por encima y por debajo de lo que se ve, para que aguanten el scroll */
const MARGIN = 130

const fields = new Map<GrassLayer, GrassField>()
const plots = new Map<GrassPlot, { layer: GrassLayer; born: number }>()
const failureListeners = new Set<() => void>()
let failed = false
let rafId = 0
let last = -Infinity
let drawn = { from: 0, to: 0 }
let light: [number, number, number] | null = null
let scrollDirty = true

const markScrolled = () => {
  scrollDirty = true
}

/* ----------------------------------------------------------- ¿Hay WebGL? */

/** Sin WebGL no hay briznas: el suelo tiene que pintar sus matas fijas */
export const grassFailed = () => failed

export function subscribeGrass(onChange: () => void): () => void {
  failureListeners.add(onChange)
  return () => failureListeners.delete(onChange)
}

function fail() {
  if (failed) return
  failed = true
  sceneReady('grass')
  failureListeners.forEach((listener) => listener())
}

/* ----------------------------------------------------------------- Reloj */

/** Parte del Hero que se ve, en píxeles CSS relativos a él; null si no se ve nada */
function visiblePart(): GroundBox | null {
  const hero = document.hidden ? null : document.getElementById('hero')
  if (!hero) return null
  const box = hero.getBoundingClientRect()
  const top = Math.max(0, -box.top)
  const height = Math.min(box.height, window.innerHeight - box.top) - top
  return height > 0 ? { left: 0, top, width: box.width, height } : null
}

/** La luz cambia poco a poco, a la par que el filtro CSS del prado */
function easeLight(seconds: number): [number, number, number] {
  const [brightness, saturation, turn] = sceneLight(sceneSky.night, sceneSky.raining)
  const goal = [brightness, saturation, (turn * Math.PI) / 180]
  const pace = Math.min(1, seconds * 1.6)
  light = goal.map((value, i) => (light ? light[i] + (value - light[i]) * pace : value)) as [number, number, number]
  return light
}

function frame(ms: number) {
  rafId = sceneFrame(frame)
  const interval = WIND_FRAME_MS - 3
  if (!scrollDirty && ms - last < interval) return
  scrollDirty = false
  const view = visiblePart()
  if (!view) return
  const from = Math.floor(view.top / RIVER_PIXEL)
  const to = Math.ceil((view.top + view.height) / RIVER_PIXEL)
  // Si el scroll se ha salido de lo pintado, no se espera al siguiente fotograma
  const covered = from >= drawn.from && to <= drawn.to
  if (covered && ms - last < interval) return

  const now = ms / 1000
  const gusts = windClock.advance(view, now)

  const tinted = easeLight(Math.min(1, (ms - last) / 1000))
  last = ms
  drawn = { from: from - MARGIN, to: to + MARGIN }
  const grown = (plot: GrassPlot) => {
    const t = Math.min(1, (now - (plots.get(plot)?.born ?? now)) / SPROUT_SECONDS)
    return t * (2 - t)
  }
  for (const [layer, field] of fields) {
    // El suelo ya se pinta de noche; el prado y las pozas se oscurecen con un filtro, y su hierba, igual
    field.draw({ time: now, gusts, ...drawn, grown, light: layer === 'ground' ? [1, 1, 0] : tinted })
  }
  if (plots.size > 0) sceneReady('grass')
}

/* ---------------------------------------------------------------- Lienzos */

/** Lo que se planta tras la pantalla de carga aparece ya crecido */
const birth = () => (isSceneCovered() ? -Infinity : performance.now() / 1000)

/** Pone en marcha el lienzo de una capa; devuelve la función que lo suelta */
export function attachGrass(canvas: HTMLCanvasElement, layer: GrassLayer): () => void {
  let field: GrassField | null = null
  let detached = false
  const onContextLost = () => {
    // Si el lienzo ya salió del DOM al desmontar, no marcamos un fallo permanente para la sesión SPA.
    if (detached || !canvas.isConnected) return
    fail()
  }
  const start = async () => {
    await afterPaint()
    if (detached) return
    const created = await createGrassField(canvas)
    if (detached) return created?.dispose()
    if (!created) return fail()
    if (failed) {
      failed = false
      failureListeners.forEach((listener) => listener())
    }
    field = created
    if (fields.size === 0) {
      scrollDirty = true
      window.addEventListener('scroll', markScrolled, { passive: true })
      rafId = sceneFrame(frame)
    }
    fields.set(layer, field)
    for (const [plot, entry] of plots) {
      if (entry.layer !== layer) continue
      field.add(plot)
      entry.born = birth()
    }
    refreshGrass()
  }
  void start()
  canvas.addEventListener('webglcontextlost', onContextLost)
  return () => {
    detached = true
    canvas.removeEventListener('webglcontextlost', onContextLost)
    if (!field) return
    field.dispose()
    if (fields.get(layer) === field) fields.delete(layer)
    if (fields.size > 0) return
    window.removeEventListener('scroll', markScrolled)
    cancelSceneFrame(rafId)
    light = null
  }
}

/** Vuelve a pintar en el próximo fotograma, sin esperar: ha cambiado el tamaño del lienzo o la hierba */
export function refreshGrass() {
  drawn = { from: 0, to: 0 }
  scrollDirty = true
}

/** Apunta una parcela de hierba. `sprouting`: brota poco a poco en vez de aparecer ya crecida */
export function registerGrass(plot: GrassPlot, layer: GrassLayer, sprouting = true) {
  plots.set(plot, { layer, born: sprouting ? birth() : -Infinity })
  fields.get(layer)?.add(plot)
  refreshGrass()
  return {
    /** Ha cambiado un trozo del dibujo de debajo */
    repaint: (x: number, y: number, pixels: ImageData) => fields.get(layer)?.repaint(plot, x, y, pixels),
    remove() {
      plots.delete(plot)
      fields.get(layer)?.remove(plot)
      refreshGrass()
    },
  }
}

export type GrassHandle = ReturnType<typeof registerGrass>

/** Avisa de cada ráfaga cuando nace, antes de que llegue a ningún sitio */
export const onGust = windClock.subscribe
