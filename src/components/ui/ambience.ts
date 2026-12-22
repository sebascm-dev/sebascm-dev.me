// Ambiente de la escena: luz de noche, nubes, chaparrones, hojas y luciérnagas. Módulo puro:
// aquí se decide qué pasa y dónde; HeroAmbience.tsx lo pinta.

import type { CritterSprite } from './critter-layer'

type Random = () => number

interface Point {
  x: number
  y: number
}

const between = (random: Random, min: number, max: number) => min + random() * (max - min)

/** Azar con semilla (mulberry32): el mismo reparto en cada pintado de React */
export function seededRandom(seed: number): Random {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* ------------------------------------------------------------------ Luz */

/**
 * Filtro CSS que oscurece y enfría una pieza de la escena; null a pleno día, para no gastar en
 * filtros que no hacen nada. Siempre con las mismas funciones, o el cambio de luz no podría fundirse.
 */
export function sceneFilter(night: number, raining: boolean): string | null {
  if (night <= 0 && !raining) return null
  const rain = raining ? 1 : 0
  const brightness = (1 - night * 0.45) * (1 - rain * 0.16)
  const saturation = (1 - night * 0.3) * (1 - rain * 0.2)
  return `brightness(${brightness.toFixed(3)}) saturate(${saturation.toFixed(3)}) hue-rotate(${(night * 7).toFixed(1)}deg)`
}

/* --------------------------------------------------------------- Nubes */

/** Tamaño en pantalla de la sombra (320×200 px de arte) */
export const CLOUD = { width: 640, height: 400 }

export interface CloudPass {
  from: Point
  to: Point
  seconds: number
}

/** Una sombra que cruza de izquierda a derecha, algo caída, y sale entera por el otro lado */
export function planCloud(width: number, height: number, random: Random): CloudPass {
  const y = between(random, -0.35, 0.75) * height
  const from = { x: -CLOUD.width, y }
  const to = { x: width, y: y + between(random, 0.05, 0.16) * width }
  return { from, to, seconds: Math.hypot(to.x - from.x, to.y - from.y) / between(random, 26, 38) }
}

export const nextCloudDelay = (random: Random) => between(random, 12, 32)

/* ----------------------------------------------------------- Chaparrón */

export const RAIN_SECONDS = 15

/** `?lluvia=1` hace llover al entrar */
export const forcesRain = (search: string) => new URLSearchParams(search).get('lluvia') === '1'

/** Segundos entre chaparrones: raro */
export const nextRainDelay = (random: Random) => between(random, 240, 540)

/** Empieza con cuatro gotas, aprieta y se va apagando (0..1) */
export function rainIntensity(seconds: number): number {
  const fadeIn = seconds / 2.5
  const fadeOut = (RAIN_SECONDS - seconds) / 4
  return Math.max(0, Math.min(1, fadeIn, fadeOut))
}

export type RainSurface = 'water' | 'ground'

export interface RainDrop extends Point {
  age: number
}

export interface RainSplash extends Point {
  age: number
  life: number
  surface: RainSurface
}

export const DROP_LIFE = 0.24
const SPLASH_LIFE: Record<RainSurface, number> = { water: 0.7, ground: 0.22 }
/** Un golpe por segundo cada tantos píxeles cuadrados, con la lluvia en su apogeo */
const AREA_PER_DROP = 4200
const MAX_DROPS_PER_SECOND = 480

/** Gotas que caen sobre un rectángulo y lo que salpican al llegar abajo */
export function createRain(surfaceAt: (x: number, y: number) => RainSurface, random: Random) {
  let drops: RainDrop[] = []
  let splashes: RainSplash[] = []
  let pending = 0

  return {
    step(dt: number, size: { width: number; height: number }, intensity: number) {
      const rate = Math.min(MAX_DROPS_PER_SECOND, (size.width * size.height) / AREA_PER_DROP)
      pending += rate * intensity * dt
      splashes = splashes.map((s) => ({ ...s, age: s.age + dt })).filter((s) => s.age < s.life)
      const falling: RainDrop[] = []
      for (const drop of drops) {
        const age = drop.age + dt
        if (age < DROP_LIFE) {
          falling.push({ ...drop, age })
          continue
        }
        const surface = surfaceAt(drop.x, drop.y)
        splashes.push({ x: drop.x, y: drop.y, age: 0, life: SPLASH_LIFE[surface], surface })
      }
      for (; pending >= 1; pending--) {
        falling.push({ x: random() * size.width, y: random() * size.height, age: 0 })
      }
      drops = falling
      return { drops, splashes }
    },
  }
}

/* --------------------------------------------------------------- Hojas */

const LEAF_SHEET = { src: '/images/scene/leaf.webp', frames: 4, size: 16 }
/** Altura de la copa, en píxeles de pantalla: es lo que se separa la sombra */
const CANOPY = 46

export interface LeafTree extends Point {
  /** Radio de la copa de la que se sueltan */
  radius: number
  /** Hacia dónde sopla ahí el aire, en px/s */
  wind: Point
}

/** Lo que hay en el suelo bajo la hoja; en el río, además, hacia dónde corre */
export type LeafGround = { kind: 'ground' | 'pond' } | { kind: 'river'; flowX: number; flowY: number }

export const nextLeafDelay = (random: Random) => between(random, 7, 18)

/**
 * Una hoja: planea desde la copa describiendo eses y, al posarse, se queda en el suelo o flota.
 * En el río se la lleva la corriente. `step` devuelve null cuando ya no queda nada que pintar.
 */
export function createLeaf(tree: LeafTree, groundAt: (x: number, y: number) => LeafGround, random: Random) {
  const angle = random() * Math.PI * 2
  const reach = Math.sqrt(random()) * tree.radius
  const position = { x: tree.x + Math.cos(angle) * reach, y: tree.y + Math.sin(angle) * reach }
  const fallSeconds = between(random, 4.5, 7.5)
  const swing = between(random, 16, 30)
  const phase = random() * Math.PI * 2
  const spin = between(random, 40, 95) * (random() < 0.5 ? -1 : 1)
  let heading = random() * 360
  let age = 0
  let rest = 0
  let restSeconds = 0
  let landed: LeafGround | null = null

  const fly = (dt: number) => {
    const sway = Math.cos(age * 2.1 + phase) * swing
    position.x += (tree.wind.x + sway) * dt
    position.y += (tree.wind.y + sway * 0.4) * dt
    heading += spin * dt
    if (age < fallSeconds) return
    landed = groundAt(position.x, position.y)
    restSeconds = landed.kind === 'ground' ? 7 : 16
  }

  const lie = (dt: number) => {
    rest += dt
    if (landed?.kind === 'ground') return
    const below = groundAt(position.x, position.y)
    if (below.kind === 'river') {
      position.x += below.flowX * 20 * dt
      position.y += below.flowY * 20 * dt
    } else if (below.kind === 'pond') {
      position.x += Math.sin(age * 0.7 + phase) * 3 * dt
      position.y += Math.cos(age * 0.5 + phase) * 3 * dt
    }
    heading += Math.sin(age * 0.8 + phase) * 14 * dt
  }

  return {
    position,
    step(dt: number): CritterSprite | null {
      age += dt
      if (landed) lie(dt)
      else fly(dt)
      if (landed && rest >= restSeconds) return null

      const height = landed ? 0 : CANOPY * (1 - Math.min(1, age / fallSeconds))
      // Al final se hunde o se seca: encoge en vez de desaparecer de golpe
      const shrink = landed ? Math.min(1, (restSeconds - rest) / 1.2) : 1
      return {
        src: LEAF_SHEET.src,
        frames: LEAF_SHEET.frames,
        frame: landed ? 0 : Math.floor(age * 5) % LEAF_SHEET.frames,
        size: LEAF_SHEET.size * (1 + (height / CANOPY) * 0.25) * shrink,
        x: position.x,
        y: position.y,
        angle: heading,
        shadow: height > 0 ? { dx: height * 0.35, dy: height * 0.6 } : undefined,
        layer: !landed ? 'air' : landed.kind === 'ground' ? 'floor' : 'water',
      }
    },
  }
}

/* --------------------------------------------------------- Luciérnagas */

export interface FireflyZone extends Point {
  radiusX: number
  radiusY: number
  count: number
}

export interface Firefly {
  /** Paseo cerrado, en desplazamientos desde el centro */
  path: Point[]
  x: number
  y: number
  wanderSeconds: number
  blinkSeconds: number
  /** Desfase, para que no parpadeen a la vez (0..1) */
  offset: number
}

/** Reparte luciérnagas por cada zona; su paseo acaba donde empezó para que el bucle no salte */
export function placeFireflies(zones: FireflyZone[], random: Random): Firefly[] {
  return zones.flatMap((zone) =>
    Array.from({ length: zone.count }, () => {
      const angle = random() * Math.PI * 2
      const reach = Math.sqrt(random())
      const stops = Array.from({ length: 4 }, () => ({ x: between(random, -34, 34), y: between(random, -28, 28) }))
      return {
        x: Math.round(zone.x + Math.cos(angle) * reach * zone.radiusX),
        y: Math.round(zone.y + Math.sin(angle) * reach * zone.radiusY),
        path: [{ x: 0, y: 0 }, ...stops, { x: 0, y: 0 }],
        wanderSeconds: between(random, 14, 24),
        blinkSeconds: between(random, 2.6, 5),
        offset: random(),
      }
    })
  )
}
