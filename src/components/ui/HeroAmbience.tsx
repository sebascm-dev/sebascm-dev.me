'use client'

// Ambiente del Hero: luz de noche, sombras de nubes, chaparrones, hojas y luciérnagas.
// Todo va dentro del Hero, así que se desplaza con la página, y solo existe a partir de xl.
//
//   z-5   suelo: luz de luna, nubes y salpicaduras, por debajo del texto (z-10)
//   z-21  estanque: lo mismo recortado a su caja, sobre el agua (z-20) y bajo los animales (z-22)
//   z-43  luciérnagas · z-44 gotas en el aire

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import {
  CLOUD,
  createLeaf,
  createRain,
  DROP_LIFE,
  forcesRain,
  nextCloudDelay,
  nextLeafDelay,
  nextRainDelay,
  placeFireflies,
  planCloud,
  RAIN_SECONDS,
  rainIntensity,
  sceneFilter,
  seededRandom,
  type Firefly,
  type LeafGround,
  type LeafTree,
  type RainDrop,
  type RainSplash,
} from './ambience'
import { heroCritters } from './critter-layer'
import { computeSceneLayout } from './HeroNatureScene'
import { POND_MASK_SRC } from './pond-shader'
import { heroRiver } from './river-store'
import { sceneSky } from './scene-sky'
import { useHeroMeadow } from './use-hero-meadow'
import { useNight } from './use-night'

/** Píxeles de pantalla por píxel de arte */
const PIXEL = 2
const PIXELATED = { imageRendering: 'pixelated' as const }
const MOON_SIZE = 56
const MAX_LEAVES = 3

/* ----------------------------------------------------------- Geometría */

interface Box {
  left: number
  top: number
  width: number
  height: number
}

interface SceneBox {
  viewport: { width: number; height: number }
  pond: Box
}

let boxSnapshot: SceneBox | null = null

/** Ventana y estanque en coordenadas del Hero (offsetLeft no depende del scroll) */
function readSceneBox(): SceneBox | null {
  const pond = document.querySelector<HTMLElement>('[data-hero-pond]')
  const next = pond && pond.offsetWidth > 0
    ? {
        viewport: { width: document.documentElement.clientWidth, height: window.innerHeight },
        pond: { left: pond.offsetLeft, top: pond.offsetTop, width: pond.offsetWidth, height: pond.offsetWidth * 0.8 },
      }
    : null
  if (JSON.stringify(next) !== JSON.stringify(boxSnapshot)) boxSnapshot = next
  return boxSnapshot
}

function subscribeResize(onChange: () => void) {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

const MASK = { width: 64, height: 51 }

/** Profundidad del agua del estanque (canal azul de su máscara), cargada una sola vez */
let pondDepth: Uint8ClampedArray | null = null
let maskRequested = false

function loadPondMask() {
  if (maskRequested) return
  maskRequested = true
  const image = new Image()
  image.onload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = MASK.width
    canvas.height = MASK.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.drawImage(image, 0, 0, MASK.width, MASK.height)
    pondDepth = ctx.getImageData(0, 0, MASK.width, MASK.height).data
  }
  image.src = POND_MASK_SRC
}

function isPondWater(pond: Box, x: number, y: number) {
  const col = Math.floor(((x - pond.left) / pond.width) * MASK.width)
  const row = Math.floor(((y - pond.top) / pond.height) * MASK.height)
  if (!pondDepth || col < 0 || row < 0 || col >= MASK.width || row >= MASK.height) return false
  return pondDepth[(row * MASK.width + col) * 4 + 2] > 60
}

/** Qué hay en un punto del Hero; `hero` es su caja en la ventana ahora mismo */
function groundAt(pond: Box, hero: DOMRect, x: number, y: number): LeafGround {
  if (isPondWater(pond, x, y)) return { kind: 'pond' }
  const river = heroRiver.sample(x + hero.left, y + hero.top)
  return river ? { kind: 'river', flowX: river.flowX, flowY: river.flowY } : { kind: 'ground' }
}

/* ----------------------------------------------------------------- Luz */

/**
 * La noche se aplica pieza a pieza, no con un velo: así el nombre, los textos y las tarjetas
 * siguen igual de claros aunque compartan altura con la escena. Se seleccionan por su
 * data-testid porque es el único nombre estable que ya tienen todas.
 */
const LIT_PIECES = [
  'hero-terrain', 'hero-river', 'river-boat', 'hero-duck-home', 'hero-nature-scene',
  'hero-critters', 'hero-critters-floor', 'hero-critters-water', 'hero-critters-ground',
  'hero-duck', 'hero-duckling', 'hero-duck-log',
].map((id) => `[data-testid="${id}"]`).concat('[data-testid="hero-pond"] > img', '[data-testid="hero-pond"] > canvas')

/** Nenúfares, juncos y árbol ya usan `filter` para su sombra: hay que repetírsela */
const LIT_PLANTS = ['.scene-bob', '.scene-sway']
const PLANT_SHADOW = 'drop-shadow(0 6px 10px rgba(0,0,0,0.75))'

function SceneLight({ night, raining }: { night: number; raining: boolean }) {
  const filter = sceneFilter(night, raining)
  const light = filter
    ? `${LIT_PIECES.join(',')}{filter:${filter};transition:filter 2s,opacity .3s}` +
      `${LIT_PLANTS.join(',')}{filter:${filter} ${PLANT_SHADOW}}` +
      `image[href$="sign.webp"]{filter:brightness(${(1 - night * 0.25).toFixed(2)})}`
    : ''
  return <style>{`@media (min-width:1280px){${light}}`}</style>
}

/** Resplandor de luna sobre el suelo */
const moonlight = (night: number) =>
  `radial-gradient(ellipse 62% 70% at 78% 12%, rgba(150,190,255,${(night * 0.13).toFixed(3)}), transparent 70%),` +
  `radial-gradient(ellipse 34% 46% at 14% 56%, rgba(150,190,255,${(night * 0.09).toFixed(3)}), transparent 72%)`

function MoonGlint({ pond, night, still }: { pond: Box; night: number; still: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (still) return
    const animation = ref.current?.animate?.(
      [{ backgroundPositionX: '0px' }, { backgroundPositionX: `${-MOON_SIZE * 4}px` }],
      { duration: 2400, iterations: Infinity, easing: 'steps(4)' }
    )
    return () => animation?.cancel()
  }, [still])

  return (
    <span
      ref={ref}
      data-testid="ambience-moon"
      className="absolute"
      style={{
        ...PIXELATED,
        left: pond.width * 0.43 - MOON_SIZE / 2,
        top: pond.height * 0.52 - MOON_SIZE / 2,
        width: MOON_SIZE,
        height: MOON_SIZE,
        opacity: night * 0.7,
        backgroundImage: 'url(/images/scene/moon-glint.webp)',
        backgroundSize: `${MOON_SIZE * 4}px ${MOON_SIZE}px`,
      }}
    />
  )
}

/* --------------------------------------------------------------- Nubes */

/** Mueve la misma sombra por el suelo y por el estanque. La anima el compositor: no hay fotogramas en JS */
function useClouds(active: boolean, refs: RefObject<HTMLElement | null>[], width: number, height: number) {
  useEffect(() => {
    if (!active) return
    let timer = 0
    let animations: Animation[] = []

    const pass = (skip: number) => {
      const { from, to, seconds } = planCloud(width, height, Math.random)
      const frames = [from, to].map(({ x, y }) => ({ transform: `translate3d(${x}px, ${y}px, 0)` }))
      animations = refs.flatMap((ref) => ref.current?.animate?.(frames, { duration: seconds * 1000, fill: 'both' }) ?? [])
      if (!animations.length) return
      animations.forEach((animation) => {
        animation.currentTime = seconds * 1000 * skip
      })
      animations[0].onfinish = () => {
        timer = window.setTimeout(() => pass(0), nextCloudDelay(Math.random) * 1000)
      }
    }

    // La primera ya va de camino al entrar
    pass(0.25)
    return () => {
      window.clearTimeout(timer)
      animations.forEach((animation) => animation.cancel())
    }
  }, [active, refs, width, height])
}

function Cloud({ cloudRef }: { cloudRef: RefObject<HTMLDivElement | null> }) {
  return (
    <div
      ref={cloudRef}
      data-testid="ambience-cloud"
      className="absolute left-0 top-0 will-change-transform"
      style={{
        ...PIXELATED,
        ...CLOUD,
        transform: `translate3d(${-CLOUD.width}px, 0, 0)`,
        backgroundImage: 'url(/images/scene/cloud-shadow.webp)',
        backgroundSize: '100% 100%',
      }}
    />
  )
}

/* ----------------------------------------------------------- Chaparrón */

function useRain(active: boolean): boolean {
  const [raining, setRaining] = useState(false)

  useEffect(() => {
    if (!active) return
    let timer = 0
    const set = (value: boolean) => {
      sceneSky.raining = value
      setRaining(value)
    }
    const wait = (seconds: number) => {
      timer = window.setTimeout(start, seconds * 1000)
    }
    const start = () => {
      // Con la pestaña oculta nadie lo vería: se deja para luego
      if (document.hidden) return wait(20)
      set(true)
      timer = window.setTimeout(() => {
        set(false)
        wait(nextRainDelay(Math.random))
      }, RAIN_SECONDS * 1000)
    }
    wait(forcesRain(window.location.search) ? 1 : nextRainDelay(Math.random))
    return () => {
      window.clearTimeout(timer)
      set(false)
    }
  }, [active])

  return raining && active
}

type Patch = [x: number, y: number, side: number]

/** Lienzo a resolución de arte que solo borra lo que pintó en el fotograma anterior */
function createSurface(canvas: HTMLCanvasElement | null) {
  const ctx = canvas?.getContext('2d')
  if (!ctx) return null
  let dirty: Patch[] = []
  return {
    ctx,
    clear() {
      dirty.forEach(([x, y, side]) => ctx.clearRect(x, y, side, side))
      dirty = []
    },
    mark: (x: number, y: number, reach: number) => dirty.push([x - reach, y - reach, reach * 2 + 1]),
  }
}

type Surface = NonNullable<ReturnType<typeof createSurface>>

/** Vista desde arriba, la gota se aleja de la cámara: un trazo que mengua hasta su sitio */
function paintDrop({ ctx, mark }: Surface, drop: RainDrop) {
  const left = 1 - drop.age / DROP_LIFE
  const x = Math.round(drop.x / PIXEL - left * 5)
  const y = Math.round(drop.y / PIXEL - left * 11)
  const length = 1 + Math.round(left * 3)
  ctx.fillStyle = `rgba(190,226,240,${(0.3 + left * 0.35).toFixed(2)})`
  for (let i = 0; i < length; i++) ctx.fillRect(x - Math.floor(i / 2), y - i, 1, 1)
  mark(x, y, 5)
}

/** Puntos de una circunferencia de cada radio, en píxeles de arte */
const RINGS = [1, 2, 3, 4, 5, 6].map((radius) => {
  const points = new Map<string, [number, number]>()
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2
    const point: [number, number] = [Math.round(Math.cos(angle) * radius), Math.round(Math.sin(angle) * radius)]
    points.set(point.join(), point)
  }
  return [...points.values()]
})

function paintSplash({ ctx, mark }: Surface, splash: RainSplash, offset: { left: number; top: number }) {
  const progress = splash.age / splash.life
  const x = Math.round((splash.x - offset.left) / PIXEL)
  const y = Math.round((splash.y - offset.top) / PIXEL)
  if (splash.surface === 'water') {
    ctx.fillStyle = `rgba(204,247,240,${((1 - progress) * 0.9).toFixed(2)})`
    const ring = RINGS[Math.min(RINGS.length - 1, Math.floor(progress * RINGS.length))]
    for (const [dx, dy] of ring) ctx.fillRect(x + dx, y + dy, 1, 1)
  } else {
    // En tierra solo saltan cuatro gotitas
    ctx.fillStyle = `rgba(168,205,220,${((1 - progress) * 0.6).toFixed(2)})`
    const reach = progress < 0.5 ? 1 : 2
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect(x + dx * reach, y + dy * reach, 1, 1)
  }
  mark(x, y, 7)
}

function RainCanvas({ canvasRef, width, height }: { canvasRef: RefObject<HTMLCanvasElement | null>; width: number; height: number }) {
  return (
    <canvas
      ref={canvasRef}
      width={Math.ceil(width / PIXEL)}
      height={Math.ceil(height / PIXEL)}
      className="absolute left-0 top-0"
      style={{ ...PIXELATED, width: Math.ceil(width / PIXEL) * PIXEL, height: Math.ceil(height / PIXEL) * PIXEL }}
    />
  )
}

/* --------------------------------------------------------- Luciérnagas */

function FireflyLight({ firefly }: { firefly: Firefly }) {
  const bodyRef = useRef<HTMLSpanElement>(null)
  const lightRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const wander = firefly.wanderSeconds * 1000
    const blink = firefly.blinkSeconds * 1000
    const animations = [
      bodyRef.current?.animate?.(
        firefly.path.map(({ x, y }) => ({ transform: `translate3d(${x}px, ${y}px, 0)`, easing: 'ease-in-out' })),
        { duration: wander, delay: -firefly.offset * wander, iterations: Infinity }
      ),
      // Largo rato apagada y un destello, como las de verdad
      lightRef.current?.animate?.(
        [{ opacity: 0.08 }, { opacity: 0.08, offset: 0.35 }, { opacity: 1, offset: 0.55 }, { opacity: 0.75, offset: 0.7 }, { opacity: 0.08 }],
        { duration: blink, delay: -firefly.offset * blink, iterations: Infinity }
      ),
    ]
    return () => animations.forEach((animation) => animation?.cancel())
  }, [firefly])

  return (
    <span ref={bodyRef} data-testid="ambience-firefly" className="absolute" style={{ left: firefly.x, top: firefly.y }}>
      <span ref={lightRef} className="block opacity-10">
        <span
          className="absolute -left-[22px] -top-[22px] h-12 w-12 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(214,255,120,0.3), rgba(190,240,90,0.1) 40%, transparent 70%)' }}
        />
        <span className="absolute h-1 w-1 bg-[#ecffa6]" />
      </span>
    </span>
  )
}

/* ------------------------------------------------------------ Conjunto */

export default function HeroAmbience() {
  const reducedMotion = useReducedMotion()
  const night = useNight()
  const meadow = useHeroMeadow()
  const box = useSyncExternalStore(subscribeResize, readSceneBox, () => null)
  const layout = useMemo(() => box && meadow && computeSceneLayout(box.viewport, box.pond, meadow), [box, meadow])
  const moving = Boolean(layout) && !reducedMotion
  const raining = useRain(moving)

  const rootRef = useRef<HTMLDivElement>(null)
  const groundCloudRef = useRef<HTMLDivElement>(null)
  const pondCloudRef = useRef<HTMLDivElement>(null)
  const cloudRefs = useMemo(() => [groundCloudRef, pondCloudRef], [])
  const groundRainRef = useRef<HTMLCanvasElement>(null)
  const pondRainRef = useRef<HTMLCanvasElement>(null)
  const airRainRef = useRef<HTMLCanvasElement>(null)

  const width = box?.viewport.width ?? 0
  const height = box?.viewport.height ?? 0
  useClouds(moving, cloudRefs, width, height)

  useEffect(() => {
    if (moving) loadPondMask()
  }, [moving])

  // Gotas, salpicaduras y ondas
  useEffect(() => {
    if (!raining || !box) return
    const [ground, pond, air] = [groundRainRef, pondRainRef, airRainRef].map((ref) => createSurface(ref.current))
    const root = rootRef.current
    if (!ground || !pond || !air || !root) return
    let hero = root.getBoundingClientRect()
    const rain = createRain((x, y) => (groundAt(box.pond, hero, x, y).kind === 'ground' ? 'ground' : 'water'), Math.random)
    const { left, top } = box.pond
    const inPond = (splash: RainSplash) =>
      splash.x > left && splash.x < left + box.pond.width && splash.y > top && splash.y < top + box.pond.height
    let rafId = 0
    let elapsed = 0
    let last = performance.now()

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame)
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000)
      last = now
      elapsed += dt
      hero = root.getBoundingClientRect()
      if (hero.bottom <= 0) return
      const { drops, splashes } = rain.step(dt, box.viewport, rainIntensity(elapsed))
      for (const surface of [ground, pond, air]) surface.clear()
      for (const splash of splashes) {
        if (inPond(splash)) paintSplash(pond, splash, box.pond)
        else paintSplash(ground, splash, { left: 0, top: 0 })
      }
      drops.forEach((drop) => paintDrop(air, drop))
    }
    rafId = window.requestAnimationFrame(frame)
    return () => window.cancelAnimationFrame(rafId)
  }, [raining, box])

  // Hojas: las pinta la capa de animales, que ya sabe de alturas y sombras
  useEffect(() => {
    if (!moving || !layout || !box) return
    const { tree } = layout.stage
    const trees: LeafTree[] = [
      // El del estanque suelta las suyas sobre el agua; el de la cigüeña, hacia el prado
      { ...layout.treePond, wind: { x: -26, y: 4 } },
      { x: tree.x, y: tree.y, radius: tree.radius, wind: { x: 6, y: 34 } },
    ]
    const removers = new Set<() => void>()
    let timer = 0

    const drop = () => {
      timer = window.setTimeout(drop, nextLeafDelay(Math.random) * 1000)
      const root = rootRef.current
      if (!root || document.hidden || removers.size >= MAX_LEAVES) return
      let hero = root.getBoundingClientRect()
      const source = trees[Math.random() < 0.6 ? 0 : 1]
      const leaf = createLeaf(source, (x, y) => groundAt(box.pond, hero, x, y), Math.random)
      const remove = heroCritters.add({
        step(dt) {
          hero = root.getBoundingClientRect()
          const sprite = leaf.step(dt)
          return sprite && [{ ...sprite, x: sprite.x + hero.left, y: sprite.y + hero.top }]
        },
        onDone: () => removers.delete(remove),
      })
      removers.add(remove)
    }
    timer = window.setTimeout(drop, 3000)
    return () => {
      window.clearTimeout(timer)
      for (const remove of [...removers]) remove()
    }
  }, [moving, layout, box])

  const fireflies = useMemo(() => {
    if (!layout || !box) return []
    const { pond } = box
    return placeFireflies(
      [
        { x: layout.meadow.x, y: layout.meadow.y, radiusX: layout.meadow.width * 0.4, radiusY: layout.meadow.height * 0.38, count: 9 },
        { x: layout.reedsPond.x, y: layout.reedsPond.y, radiusX: 46, radiusY: 34, count: 4 },
        { x: pond.left + pond.width * 0.5, y: pond.top + pond.height * 0.5, radiusX: pond.width * 0.36, radiusY: pond.height * 0.3, count: 5 },
      ],
      seededRandom(23)
    )
  }, [layout, box])

  if (!box || !layout) return null
  const { pond } = box
  const layer = 'pointer-events-none absolute inset-0 overflow-hidden select-none'
  const glow = raining ? 0 : Math.max(0, (night - 0.4) / 0.6)

  return (
    <>
      <SceneLight night={night} raining={raining} />

      <div ref={rootRef} aria-hidden="true" data-testid="hero-ambience" className={`${layer} z-[5]`}>
        {night > 0 && <div className="absolute inset-0" style={{ background: moonlight(night) }} />}
        {moving && <Cloud cloudRef={groundCloudRef} />}
        {raining && <RainCanvas canvasRef={groundRainRef} width={width} height={height} />}
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-[21] select-none overflow-hidden"
        style={{ left: pond.left, top: pond.top, width: pond.width, height: pond.height }}
      >
        {night > 0 && <MoonGlint pond={pond} night={night} still={reducedMotion} />}
        {moving && (
          <div className="absolute" style={{ left: -pond.left, top: -pond.top }}>
            <Cloud cloudRef={pondCloudRef} />
          </div>
        )}
        {raining && <RainCanvas canvasRef={pondRainRef} width={pond.width} height={pond.height} />}
      </div>

      {moving && glow > 0 && (
        <div aria-hidden="true" className={`${layer} z-[43]`} style={{ opacity: glow }}>
          {fireflies.map((firefly, i) => (
            <FireflyLight key={i} firefly={firefly} />
          ))}
        </div>
      )}

      {raining && (
        <div aria-hidden="true" className={`${layer} z-[44]`}>
          <RainCanvas canvasRef={airRainRef} width={width} height={height} />
        </div>
      )}
    </>
  )
}
