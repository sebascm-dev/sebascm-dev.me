'use client'

// Escena del móvil y la tableta: un río vertical que recorre toda la página, con la familia de patos
// nadando a la altura de lo que se lee. Mide el contenido ya maquetado y traza el cauce a su
// alrededor, así que los textos y tablones no dependen de ella: sin JavaScript se leen igual.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import HeroRiver from './HeroRiver'
import { playDuckQuack } from './duck-sound'
import { sceneFilter } from './ambience'
import CloudShadows from './CloudShadows'
import { BROOD, DUCK_HEADINGS, DUCK_POSES, familyGoal, JourneyFamily, type FamilySprite } from './journey-family'
import HeroGrass, { useLiveGrass } from './HeroGrass'
import { plantMeadow } from './meadow-grass'
import ProjectGroves from './ProjectGroves'
import type { Box, GroveSpot } from './grove'
import type { GroveTheme, Keepsake } from './grove-theme'
import {
  axisXAt,
  buildFamilyRoute,
  buildJourneyPath,
  nestMeadow,
  type JourneyLayout,
  type Side,
} from './journey-path'
import { pondRipple } from './pond-ripples'
import { RIVER_PIXEL } from './river-geometry'
import { heroRiver } from './river-store'
import { cancelSceneFrame, sceneFrame } from './scene-clock'
import { sceneReady } from './scene-ready'
import { paintTerrain } from './terrain'
import { BEDTIME } from './day-clock'
import { offsetBox } from './scene-measure'
import { useNight } from './use-night'

const PIXELATED = { imageRendering: 'pixelated' as const }
/** Lado de cada celda de las hojas de sprites, en píxeles de arte */
const DUCK_CELL = 56
const DUCKLING_CELL = 42
/** Tope a 60 fps: movimiento fluido en 60 Hz sin duplicar el trabajo en pantallas ProMotion de 120 Hz */
const FAMILY_FRAME_MS = 1000 / 60

/* ------------------------------------------------------------- Medidas */

function boxIn(root: HTMLElement, selector: string) {
  const element = root.querySelector<HTMLElement>(selector)
  return element && offsetBox(root, element)
}

interface SceneLayout extends JourneyLayout {
  stops: (JourneyLayout['stops'][number] & GroveSpot)[]
}

function measure(root: HTMLElement): SceneLayout | null {
  const pond = boxIn(root, '[data-hero-pond]')
  const column = boxIn(root, '[data-journey-column]')
  const intro = boxIn(root, '[data-journey-intro]')
  const title = boxIn(root, '[data-journey-title]')
  const nest = boxIn(root, '[data-journey-nest]')
  const sea = boxIn(root, '[data-journey-footer]')
  if (!pond?.width || !column?.width || !intro || !title || !nest) return null
  return {
    height: root.offsetHeight,
    column: { left: column.left, width: column.width },
    pond: { left: pond.left, top: pond.top, width: pond.width },
    intro: { top: intro.top, bottom: intro.top + intro.height },
    title,
    bio: boxIn(root, '[data-journey-bio]') ?? undefined,
    stops: [...root.querySelectorAll<HTMLElement>('[data-journey-stop]')].map((element) => {
      const box = offsetBox(root, element)
      const part = (selector: string) => {
        const child = element.querySelector<HTMLElement>(selector)
        return child && offsetBox(root, child)
      }
      const theme = element.dataset.groveTheme as GroveTheme | undefined
      const keepsake = element.dataset.groveKeepsake as Keepsake | undefined
      return {
        side: element.dataset.journeyStop as Side,
        top: box.top,
        bottom: box.top + box.height,
        pool: part('[data-journey-pool]'),
        text: part('[data-journey-text]') ?? box,
        ...(theme ? { kind: { theme, keepsake } } : {}),
      }
    }),
    nest: { top: nest.top, height: nest.height },
    sea: sea ? { top: sea.top } : undefined,
  }
}

/* -------------------------------------------------------------- Piezas */

function Meadow({ layout, filter }: { layout: JourneyLayout; filter?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useLiveGrass()
  const terrain = useMemo(() => paintTerrain(nestMeadow(layout), null, null), [layout])
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const image = new ImageData(terrain.pixels, terrain.cols, terrain.rows)
    ctx.putImageData(image, 0, 0)
    return live ? plantMeadow(image, terrain).remove : undefined
  }, [terrain, live])
  return (
    // Con su medida desde el primer pintado: si se coloca después, el navegador lo cuenta como un salto
    <canvas
      ref={ref}
      data-testid="journey-meadow"
      width={terrain.cols}
      height={terrain.rows}
      className="absolute max-w-none"
      style={{
        ...PIXELATED,
        width: terrain.cols * RIVER_PIXEL,
        height: terrain.rows * RIVER_PIXEL,
        left: terrain.left * RIVER_PIXEL,
        top: terrain.top * RIVER_PIXEL,
        filter,
      }}
    />
  )
}

interface PropBox {
  src: string
  x: number
  y: number
  width: number
  height: number
  className?: string
}

function Prop({ src, x, y, width, height, className = '' }: PropBox) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/scene/${src}.webp`}
      alt=""
      draggable={false}
      width={width}
      height={height}
      className={`absolute max-w-none drop-shadow-[0_8px_14px_rgba(0,0,0,0.75)] ${className}`}
      style={{ ...PIXELATED, left: x - width / 2, top: y - height / 2, width, height }}
    />
  )
}

/** Las hojas de sprites van de fondo en CSS: así se sabe cuándo se pueden pintar */
const loadSheet = (name: string) => {
  const image = new Image()
  image.src = `/images/scene/${name}-sheet.webp`
  return image.decode().catch(() => {})
}

/** Discos en fila que cubren una caja de texto */
function textClearings(box: Box) {
  const radius = box.height / 2 + 14
  const count = Math.max(1, Math.ceil(box.width / radius))
  return Array.from({ length: count + 1 }, (_, i) => ({
    x: box.left + (box.width * i) / count - (i === count ? radius * 0.3 : 0),
    y: box.top + box.height / 2,
    radius,
  }))
}

/** Árbol de la cigüeña: a la izquierda, entre el último tablón y el prado; ahí el río ya va a la derecha */
function treeSpot({ stops, intro, nest, column }: JourneyLayout) {
  return { x: column.left + 44, y: ((stops.at(-1)?.bottom ?? intro.bottom) + nest.top) / 2 + 14 }
}

/* ------------------------------------------------------------- Familia */

function Family({ layout, route, still, night }: {
  layout: JourneyLayout
  route: ReturnType<typeof buildFamilyRoute>
  still: boolean
  night: number
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const refs = useRef<(HTMLElement | null)[]>([])
  const familyRef = useRef<JourneyFamily | null>(null)
  const nightRef = useRef(night)

  useEffect(() => {
    nightRef.current = night
  }, [night])

  useEffect(() => {
    void Promise.all(['duck', 'duckling'].map(loadSheet)).then(() => sceneReady('ducks'))
  }, [])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    if (familyRef.current) familyRef.current.setRoute(route)
    const family = (familyRef.current ??= new JourneyFamily(route))
    const { pond } = layout
    const mouthY = pond.top + pond.width * 0.72

    const paint = (sprites: FamilySprite[]) =>
      sprites.forEach(({ x, y, col, row }, i) => {
        const element = refs.current[i]
        if (!element) return
        const side = (i === 0 ? DUCK_CELL : DUCKLING_CELL) * RIVER_PIXEL
        element.style.transform = `translate3d(${Math.round(x - side / 2)}px, ${Math.round(y - side / 2)}px, 0)`
        element.style.backgroundPosition = `${-col * side}px ${-row * side}px`
        element.style.opacity = '1'
      })

    if (still) {
      paint(family.step(0, 0).sprites)
      return
    }

    let rafId = 0
    let last = performance.now()
    const frame = (now: number) => {
      rafId = sceneFrame(frame)
      if (document.hidden || now - last < FAMILY_FRAME_MS - 3) return
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000)
      last = now
      const box = root.getBoundingClientRect()
      const goal = familyGoal(route, -box.top, window.innerHeight, box.height - window.innerHeight)
      const { sprites, ripples } = family.step(dt, goal, nightRef.current >= BEDTIME)
      paint(sprites)
      for (const { x, y, strength } of ripples) {
        if (y < mouthY) pondRipple((x - pond.left) / pond.width, (y - pond.top) / (pond.width * 0.8), strength)
        else heroRiver.ripple(x + box.left, y + box.top, strength)
      }
    }
    rafId = sceneFrame(frame)
    return () => cancelSceneFrame(rafId)
  }, [layout, route, still])

  const sprite = (name: string, cell: number) => ({
    ...PIXELATED,
    width: cell * RIVER_PIXEL,
    height: cell * RIVER_PIXEL,
    opacity: 0,
    backgroundImage: `url(/images/scene/${name}-sheet.webp)`,
    backgroundSize: `${cell * RIVER_PIXEL * DUCK_HEADINGS}px ${cell * RIVER_PIXEL * DUCK_POSES}px`,
    filter: sceneFilter(night, false) ?? undefined,
  })

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      {Array.from({ length: BROOD }, (_, i) => (
        <span
          key={i}
          ref={(node) => {
            refs.current[i + 1] = node
          }}
          data-testid="journey-duckling"
          aria-hidden="true"
          className="absolute left-0 top-0 transition-opacity duration-300 will-change-transform"
          style={sprite('duckling', DUCKLING_CELL)}
        />
      ))}
      <div
        ref={(node) => {
          refs.current[0] = node
        }}
        data-testid="journey-duck"
        className="absolute left-0 top-0 transition-opacity duration-300 will-change-transform"
        style={sprite('duck', DUCK_CELL)}
      >
        <button
          type="button"
          aria-label="Pato blanco: tócalo para que haga cuac"
          className="pointer-events-auto absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          onClick={() => {
            familyRef.current?.quack()
            playDuckQuack()
          }}
        />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ Conjunto */

export default function JourneyScene() {
  const router = useRouter()
  const reducedMotion = useReducedMotion()
  const night = useNight()
  const rootRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<SceneLayout | null>(null)
  /** Hueco de la captura de cada parada */
  const [slots, setSlots] = useState<(HTMLElement | null)[]>([])
  const nightRef = useRef(night)

  useEffect(() => {
    nightRef.current = night
  }, [night])

  useEffect(() => {
    const hero = rootRef.current?.parentElement
    if (!hero) return
    const sync = () => {
      const next = measure(hero)
      setLayout((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next))
      setSlots((current) => {
        const found = [...hero.querySelectorAll<HTMLElement>('[data-journey-stop]')].map((stop) => stop.querySelector<HTMLElement>('[data-journey-pool]'))
        return found.length === current.length && found.every((slot, i) => slot === current[i]) ? current : found
      })
    }
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(hero)
    // El texto puede crecer sin que cambie el alto del Hero: se miran también sus partes
    hero.querySelectorAll('[data-journey-intro], [data-journey-stop]').forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  const scene = useMemo(() => {
    if (!layout) return null
    const path = buildJourneyPath(layout)
    const meadow = nestMeadow(layout)
    return {
      path,
      route: buildFamilyRoute(layout, path),
      // Ni sobre el prado ni sobre las letras crecen matas
      clearings: [{ x: meadow.x, y: meadow.y, radius: meadow.width * 0.52 }, ...[layout.title, ...(layout.bio ? [layout.bio] : []), ...layout.stops.map(({ text }) => text)].flatMap(textClearings)],
      axisX: (y: number) => axisXAt(path, y),
    }
  }, [layout])

  const waterNight = useCallback(() => nightRef.current, [])
  const filter = sceneFilter(night, false) ?? undefined
  const lushAt = useCallback(() => 0.62, [])

  if (!layout || !scene) return <div ref={rootRef} aria-hidden="true" className="absolute inset-0" />

  const { pond } = layout
  const pondAt = (u: number, v: number) => ({ x: pond.left + pond.width * u, y: pond.top + pond.width * 0.8 * v })
  const meadow = nestMeadow(layout)
  const onMeadow = (u: number, v: number) => ({
    x: meadow.x + (u / 220 - 0.5) * meadow.width,
    y: meadow.y + (v / 170 - 0.5) * meadow.height,
  })
  const tree = treeSpot(layout)
  const treeSide = 176

  return (
    <>
      <div ref={rootRef} data-testid="journey-scene" aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden">
        <ProjectGroves spots={layout.stops} slots={slots} axisX={scene.axisX} filter={filter} />
        <Meadow layout={layout} filter={filter} />
        <HeroGrass layer="meadow" />
        <HeroRiver
          path={scene.path}
          width={layout.column.left * 2 + layout.column.width}
          height={layout.height}
          clearings={scene.clearings}
          lushAt={lushAt}
          tall
          night={waterNight}
        />
        <div style={{ filter }}>
          <Prop src="nest" {...onMeadow(80, 70)} width={meadow.width * 0.34} height={meadow.width * 0.34} className="!drop-shadow-none" />
          <Prop src="food" {...onMeadow(152, 92)} width={meadow.width * 0.27} height={meadow.width * 0.27} className="!drop-shadow-none" />
          {/* Copa y cigüeña se mueven juntas cuando pasa una ráfaga */}
          <div className="scene-gust absolute" style={{ left: tree.x - treeSide / 2, top: tree.y - treeSide / 2, width: treeSide, height: treeSide }}>
            <Prop src="tree-nest" x={treeSide / 2} y={treeSide / 2} width={treeSide} height={treeSide} />
            <span
              className="scene-stork pointer-events-none absolute"
              style={{
                ...PIXELATED,
                left: treeSide * 0.6 - 48,
                top: treeSide * 0.6 - 48,
                width: 96,
                height: 96,
                backgroundImage: 'url(/images/scene/stork-sit.webp)',
                backgroundSize: '384px 96px',
              }}
            />
            {/* Acceso discreto al login al pulsar el nido de la cigüeña */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="journey-stork-nest"
              className="pointer-events-auto absolute left-[60%] top-[60%] h-[36%] w-[36%] -translate-x-1/2 -translate-y-1/2 cursor-default rounded-full"
              onPointerDown={() => router.prefetch?.('/login')}
              onClick={(event) => {
                event.stopPropagation()
                router.push('/login')
              }}
            />
          </div>
        </div>
      </div>

      <Family layout={layout} route={scene.route} still={reducedMotion} night={night} />

      {/* Plantas del estanque: las copas tapan a los patos (sin drop-shadow CSS animado sobre el estanque móvil) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[6] select-none overflow-hidden" style={{ height: pond.top + pond.width, filter }}>
        <Prop src="lilypad" {...pondAt(0.8, 0.42)} width={52} height={42} className="scene-bob !drop-shadow-none" />
        <Prop src="lilypad" {...pondAt(0.3, 0.34)} width={40} height={32} className="scene-bob !drop-shadow-none" />
        <Prop src="reeds" {...pondAt(0.15, 0.78)} width={64} height={64} className="scene-sway !drop-shadow-none" />
        <span
          className="absolute rounded-full"
          style={{
            left: pondAt(0.07, 0.2).x - 32,
            top: pondAt(0.07, 0.2).y - 16,
            width: 64,
            height: 44,
            background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.48) 0%, transparent 72%)',
          }}
        />
        <Prop src="bush" {...pondAt(0.07, 0.2)} width={68} height={62} className="scene-gust !drop-shadow-none" />
        <span
          className="absolute rounded-full"
          style={{
            left: pondAt(0.99, 0.5).x - 62,
            top: pondAt(0.99, 0.5).y - 36,
            width: 124,
            height: 92,
            background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.52) 0%, transparent 72%)',
          }}
        />
        <Prop src="tree" {...pondAt(0.99, 0.5)} width={126} height={118} className="scene-sway !drop-shadow-none" />
      </div>

      {/* Por encima de patos y copas, y por debajo de los textos (z-10) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[7] select-none overflow-hidden">
        <CloudShadows strength={0.24} />
      </div>
    </>
  )
}
