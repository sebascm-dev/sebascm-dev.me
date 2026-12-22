'use client'

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import type { DuckCrumb, DuckSceneObjects, PondRect } from './duck-ai'
import HeroStage from './HeroStage'
import { computeMeadow, computeStage, heroTextLeftFor, type StageBox } from './scene-stage'
import { useHeroMeadow } from './use-hero-meadow'

export interface SceneParticle {
  id: number
  x: number
  y: number
  dx: number
  dy: number
  rot: number
  kind: 'leaf' | 'seed' | 'drop' | 'heart' | 'z'
}

/** Color y contorno de las partículas que son un simple píxel: hoja y semilla */
const PARTICLE_STYLE = {
  leaf: { width: 6, fill: '#4d9e57', edge: '#1e3d28' },
  seed: { width: 4, fill: '#facc15', edge: '#78350f' },
}

/** Las que tienen dibujo propio, con su tamaño en pantalla */
const PARTICLE_SPRITE = {
  drop: { src: '/images/scene/drop.webp', width: 8, height: 8 },
  heart: { src: '/images/scene/heart.webp', width: 14, height: 12 },
  z: { src: '/images/scene/zzz.webp', width: 12, height: 12 },
}

function Particle({ particle }: { particle: SceneParticle }) {
  const { x, y, dx, dy, rot, kind } = particle
  const floats = kind === 'heart' || kind === 'z'
  const motion = {
    left: `${x}px`,
    top: `${y}px`,
    ['--dx' as string]: `${dx}px`,
    ['--dy' as string]: `${dy}px`,
    ['--rot' as string]: `${rot}deg`,
  }
  const className = `${floats ? 'scene-float' : 'scene-particle'} pointer-events-none absolute block`

  if (kind === 'leaf' || kind === 'seed') {
    const { width, fill, edge } = PARTICLE_STYLE[kind]
    return (
      <span
        className={className}
        style={{ ...motion, width: `${width}px`, height: '4px', backgroundColor: fill, boxShadow: `0 0 0 1px ${edge}` }}
      />
    )
  }
  const { src, width, height } = PARTICLE_SPRITE[kind]
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      data-testid={`hero-particle-${kind}`}
      src={src}
      alt=""
      draggable={false}
      width={width}
      height={height}
      className={`${className} max-w-none`}
      style={{ ...motion, width: `${width}px`, height: `${height}px`, imageRendering: 'pixelated' }}
    />
  )
}

export interface WetFootprint {
  id: number
  x: number
  y: number
  heading: number
}

interface HeroNatureSceneProps {
  viewport: { width: number; height: number }
  pondRect: PondRect | null
  rustleTicks: Record<string, number>
  feederTick: number
  particles: SceneParticle[]
  footprints: WetFootprint[]
  crumbs: DuckCrumb[]
  onSceneLayout: (objects: DuckSceneObjects) => void
  /** La misma escena sin el scroll, en coordenadas del documento: para los animales */
  onStillLayout?: (objects: DuckSceneObjects) => void
  onFeederClick: (x: number, y: number) => void
  onBushClick: (id: string, x: number, y: number) => void
}

const emptySubscribe = () => () => {}

/**
 * Calcula las posiciones de todos los elementos naturales del Hero en función del viewport
 * y del estanque real, enmarcando los bordes sin invadir nunca el texto ni la gráfica.
 */
export function computeSceneLayout(
  viewport: { width: number; height: number },
  pondRect: PondRect | null,
  meadowBox?: StageBox | null
) {
  const vw = Math.max(1280, viewport.width)
  const vh = Math.max(700, viewport.height)
  const pond = pondRect && pondRect.width > 0
    ? pondRect
    : { left: vw - 452, top: 0, width: 420, height: 336 }

  const heroTextLeft = heroTextLeftFor(vw)
  // El estanque está pegado arriba del Hero: su top negativo es el scroll, y la casa baja con él
  const scroll = pondRect && pondRect.width > 0 ? pond.top : 0

  const treePond = {
    id: 'tree-pond',
    x: Math.round(pond.left + pond.width * 0.98),
    y: Math.round(pond.top + pond.height * 0.47),
    width: 132,
    height: 124,
    radius: 36,
  }

  const bushPondLeft = {
    id: 'bush-pond-left',
    x: Math.round(pond.left + pond.width * 0.08),
    y: Math.round(pond.top + pond.height * 0.14),
    width: 66,
    height: 60,
    radius: 26,
  }

  const reedsPond = {
    id: 'reeds-pond',
    x: Math.round(pond.left + pond.width * 0.14),
    y: Math.round(pond.top + pond.height * 0.80),
    width: 52,
    height: 52,
  }

  const lilypad1 = {
    x: Math.round(pond.left + pond.width * 0.77),
    y: Math.round(pond.top + pond.height * 0.57),
    width: 46,
    height: 38,
    rot: -12,
  }

  const lilypad2 = {
    x: Math.round(pond.left + pond.width * 0.67),
    y: Math.round(pond.top + pond.height * 0.74),
    width: 40,
    height: 33,
    rot: 138,
  }

  const rightClusterY = Math.round(Math.max(pond.height + 104, vh * 0.52) + scroll)
  const rockRight = {
    id: 'rock-right',
    x: Math.round(vw - 214),
    y: rightClusterY,
    width: 64,
    height: 46,
    radius: 26,
  }

  const bushRight = {
    id: 'bush-right',
    x: Math.round(vw - 256),
    y: rightClusterY + 34,
    width: 60,
    height: 54,
    radius: 25,
  }

  // Casa de los patos en el margen izquierdo: un prado con su nido y la comida (vista cenital)
  const still = meadowBox ?? computeMeadow({ viewportWidth: vw, viewportHeight: vh, actionsBottom: null })
  const meadow = { ...still, y: still.y + scroll }
  /** Sitúa una pieza por sus coordenadas dentro del sprite del prado (220×170) */
  const onMeadow = (u: number, v: number) => ({
    x: Math.round(meadow.x + (u / 220 - 0.5) * meadow.width),
    y: Math.round(meadow.y + (v / 170 - 0.5) * meadow.height),
  })
  // Nido y comida no menguan tanto como el prado: el pato tiene que caber
  const scale = Math.max(0.68, meadow.width / 440)

  const nest = {
    ...onMeadow(80, 70),
    width: Math.round(96 * scale),
    height: Math.round(96 * scale),
    radius: Math.round(34 * scale),
  }

  const feeder = {
    ...onMeadow(152, 108),
    width: Math.round(112 * scale),
    height: Math.round(96 * scale),
    radius: 32,
  }

  const stage = computeStage({ viewportWidth: vw, heroTextLeft, scroll, meadow })

  const objects: DuckSceneObjects = {
    feeder: { x: feeder.x, y: feeder.y, radius: feeder.radius },
    lilypads: [lilypad1, lilypad2].map(({ x, y }) => ({ x, y })),
    turtleRock: { x: rockRight.x, y: rockRight.y },
    obstacles: [
      { id: treePond.id, x: treePond.x, y: treePond.y, radius: treePond.radius },
      { id: rockRight.id, x: rockRight.x, y: rockRight.y, radius: rockRight.radius },
      { id: 'tree-nest', x: stage.tree.x, y: stage.tree.y, radius: stage.tree.radius },
    ],
    nest: { x: nest.x, y: nest.y, radius: nest.radius },
    // Zona de juego: la mitad baja del prado, porque su esquina superior derecha está vacía
    home: {
      x: Math.round(meadow.x - meadow.width * 0.05),
      y: Math.round(meadow.y + meadow.height * 0.09),
      width: Math.round(meadow.width * 0.66),
      height: Math.round(meadow.height * 0.52),
    },
    puddle: { x: stage.puddle.x, y: stage.puddle.y, radius: Math.round(stage.puddle.width * 0.25) },
    bushes: [
      { id: bushPondLeft.id, x: bushPondLeft.x, y: bushPondLeft.y, radius: bushPondLeft.radius },
      { id: bushRight.id, x: bushRight.x, y: bushRight.y, radius: bushRight.radius },
    ],
  }

  return {
    treePond,
    bushPondLeft,
    reedsPond,
    lilypad1,
    lilypad2,
    rockRight,
    bushRight,
    meadow,
    nest,
    feeder,
    stage,
    objects,
  }
}

/**
 * Escena natural pixel-art alrededor del Hero:
 * - Casa de los patos a la izquierda: prado, nido y comida (clic en la comida para llamarlos).
 * - Árbol cenital, rocas con musgo, arbustos agitables, juncos, nenúfares y luciérnagas cian.
 * - Huellas húmedas al salir del agua, migas de pan por doble clic y partículas de hojas/semillas.
 */
export default function HeroNatureScene({
  viewport,
  pondRect,
  rustleTicks,
  feederTick,
  particles,
  footprints,
  crumbs,
  onSceneLayout,
  onStillLayout,
  onFeederClick,
  onBushClick,
}: HeroNatureSceneProps) {
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const meadow = useHeroMeadow()
  const layout = useMemo(() => computeSceneLayout(viewport, pondRect, meadow), [viewport, pondRect, meadow])
  // La casa va en el flujo del documento, sin scroll en sus coordenadas: así no tiembla sobre el terreno
  const home = useMemo(
    () => computeSceneLayout(viewport, pondRect && { ...pondRect, top: 0 }, meadow),
    [viewport, pondRect, meadow]
  )

  useEffect(() => {
    onSceneLayout(layout.objects)
  }, [layout.objects, onSceneLayout])

  useEffect(() => {
    onStillLayout?.(home.objects)
  }, [home.objects, onStillLayout])

  if (!hydrated) return null

  const fireflies = [
    {
      x: layout.treePond.x - 42,
      y: layout.treePond.y - 46,
      delay: '0s',
      fx1: '12px',
      fy1: '-14px',
      fx2: '-9px',
      fy2: '-5px',
    },
    {
      x: layout.bushPondLeft.x + 18,
      y: layout.bushPondLeft.y + 8,
      delay: '2.1s',
      fx1: '-10px',
      fy1: '-10px',
      fx2: '8px',
      fy2: '6px',
    },
    {
      x: layout.feeder.x + 26,
      y: layout.feeder.y - 34,
      delay: '3.8s',
      fx1: '9px',
      fy1: '-12px',
      fx2: '-7px',
      fy2: '4px',
    },
  ]

  const bushes = [layout.bushPondLeft, layout.bushRight]

  return createPortal(
    <>
      {/* Casa de los patos: nido, charco, árbol de la cigüeña y comida, sobre el suelo que pinta HeroTerrain */}
      <div
        data-testid="hero-duck-home"
        className="pointer-events-none absolute left-0 top-0 z-[15] hidden w-full select-none overflow-hidden xl:block"
        style={{ height: `${viewport.height}px` }}
        onDragStart={(e) => e.preventDefault()}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          data-testid="hero-duck-nest"
          src="/images/scene/nest.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          width={home.nest.width}
          height={home.nest.height}
          className="pointer-events-none absolute"
          style={{
            left: `${home.nest.x - home.nest.width / 2}px`,
            top: `${home.nest.y - home.nest.height / 2}px`,
            width: `${home.nest.width}px`,
            height: `${home.nest.height}px`,
            imageRendering: 'pixelated',
          }}
        />

        <HeroStage stage={home.stage} perch={layout.stage.stork} viewportWidth={viewport.width} />

        {/* Comida en el suelo (clic para esparcir grano y llamar al pato) */}
        <button
          type="button"
          data-testid="hero-duck-feeder"
          data-cursor="pointer"
          title="Comida de los patos — haz clic para llamarlos a comer"
          aria-label="Comida de los patos — haz clic para echar grano y llamarlos a comer"
          onClick={(event) => {
            event.stopPropagation()
            onFeederClick(layout.feeder.x, layout.feeder.y)
          }}
          className="pointer-events-auto absolute transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none"
          style={{
            left: `${home.feeder.x - home.feeder.width / 2}px`,
            top: `${home.feeder.y - home.feeder.height / 2}px`,
            width: `${home.feeder.width}px`,
            height: `${home.feeder.height}px`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={`feeder-${feederTick}`}
            src="/images/scene/food.webp"
            alt=""
            aria-hidden="true"
            draggable={false}
            width={home.feeder.width}
            height={home.feeder.height}
            className={`pointer-events-none relative block h-full w-full drop-shadow-[0_3px_3px_rgba(0,0,0,0.55)] ${
              feederTick > 0 ? 'scene-feeder-pop' : ''
            }`}
            style={{ imageRendering: 'pixelated' }}
          />
        </button>
      </div>

      {/* Capa inferior de escena (z-15): huellas húmedas, migas, rocas y arbustos */}
      <div
        data-testid="hero-nature-scene"
        className="pointer-events-none fixed inset-0 z-[15] hidden select-none overflow-hidden xl:block"
        onDragStart={(e) => e.preventDefault()}
      >
        {/* Huellas húmedas que deja el pato tras salir del estanque */}
        {footprints.map((fp) => (
          <div
            key={fp.id}
            aria-hidden="true"
            className="scene-footprint pointer-events-none absolute"
            style={{
              left: `${fp.x}px`,
              top: `${fp.y}px`,
              transform: `translate(-50%, -50%) rotate(${Math.round((-fp.heading * 180) / Math.PI + 180)}deg)`,
            }}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
              <path
                d="M5 1.5L2 7.5H4.2L5 5.5L5.8 7.5H8L5 1.5Z"
                fill="rgba(103, 232, 249, 0.55)"
              />
            </svg>
          </div>
        ))}

        {/* Migas de pan soltadas por doble clic */}
        {crumbs.map((c) => (
          <div
            key={c.id}
            data-testid="hero-duck-crumb"
            aria-hidden="true"
            className="pointer-events-none absolute"
            style={{
              left: `${c.x}px`,
              top: `${c.y}px`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <div className="h-2.5 w-2.5 rounded-[2px] border border-[#5c3a14] bg-[#f7c95c] shadow-[0_2px_6px_rgba(0,0,0,0.65)]" />
          </div>
        ))}

        {/* Rocas con musgo (obstáculos reales que el pato esquiva) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/scene/rock-cluster.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          width={layout.rockRight.width}
          height={layout.rockRight.height}
          className="pointer-events-none absolute opacity-90 drop-shadow-[0_8px_16px_rgba(0,0,0,0.75)]"
          style={{
            left: `${layout.rockRight.x - layout.rockRight.width / 2}px`,
            top: `${layout.rockRight.y - layout.rockRight.height / 2}px`,
            width: `${layout.rockRight.width}px`,
            height: `${layout.rockRight.height}px`,
            imageRendering: 'pixelated',
          }}
        />

        {/* Arbustos interactivos (se agitan y sueltan hojitas al pasar el pato o hacer clic) */}
        {bushes.map((bush) => {
          const tick = rustleTicks[bush.id] ?? 0
          return (
            <button
              key={bush.id}
              type="button"
              data-testid={`hero-bush-${bush.id}`}
              data-cursor="pointer"
              aria-label="Arbusto interactivo"
              onClick={(event) => {
                event.stopPropagation()
                onBushClick(bush.id, bush.x, bush.y)
              }}
              className="pointer-events-auto absolute focus-visible:outline-none"
              style={{
                left: `${bush.x - bush.width / 2}px`,
                top: `${bush.y - bush.height / 2}px`,
                width: `${bush.width}px`,
                height: `${bush.height}px`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={`${bush.id}-${tick}`}
                src="/images/scene/bush.webp"
                alt=""
                aria-hidden="true"
                draggable={false}
                width={bush.width}
                height={bush.height}
                className={`pointer-events-none block h-full w-full opacity-95 drop-shadow-[0_10px_18px_rgba(0,0,0,0.8)] ${
                  tick > 0 ? 'scene-rustle' : ''
                }`}
                style={{ imageRendering: 'pixelated' }}
              />
            </button>
          )
        })}
      </div>

      {/* Corazones y «z»: por encima de los patos, o los taparían (z-41) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[41] hidden select-none overflow-hidden xl:block"
      >
        {particles
          .filter((pt) => pt.kind === 'heart' || pt.kind === 'z')
          .map((pt) => (
            <Particle key={pt.id} particle={pt} />
          ))}
      </div>

      {/* Capa sobre el estanque (z-25): nenúfares, juncos de orilla, árbol lateral, partículas y luciérnagas */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[25] hidden select-none overflow-hidden xl:block"
      >
        {/* Nenúfares flotando en el agua tranquila */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/scene/lilypad.webp"
          alt=""
          draggable={false}
          width={layout.lilypad1.width}
          height={layout.lilypad1.height}
          className="scene-bob pointer-events-none absolute opacity-95 drop-shadow-[0_3px_5px_rgba(4,24,36,0.65)]"
          style={{
            left: `${layout.lilypad1.x - layout.lilypad1.width / 2}px`,
            top: `${layout.lilypad1.y - layout.lilypad1.height / 2}px`,
            width: `${layout.lilypad1.width}px`,
            height: `${layout.lilypad1.height}px`,
            imageRendering: 'pixelated',
            ['--base-rot' as string]: `${layout.lilypad1.rot}deg`,
          }}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/scene/lilypad.webp"
          alt=""
          draggable={false}
          width={layout.lilypad2.width}
          height={layout.lilypad2.height}
          className="scene-bob pointer-events-none absolute opacity-90 drop-shadow-[0_2px_4px_rgba(4,24,36,0.6)]"
          style={{
            left: `${layout.lilypad2.x - layout.lilypad2.width / 2}px`,
            top: `${layout.lilypad2.y - layout.lilypad2.height / 2}px`,
            width: `${layout.lilypad2.width}px`,
            height: `${layout.lilypad2.height}px`,
            imageRendering: 'pixelated',
            animationDelay: '1.6s',
            ['--base-rot' as string]: `${layout.lilypad2.rot}deg`,
          }}
        />

        {/* Juncos de orilla meciendo suavemente sobre la arena inferior izquierda del estanque */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/scene/reeds.webp"
          alt=""
          draggable={false}
          width={layout.reedsPond.width}
          height={layout.reedsPond.height}
          className="scene-sway pointer-events-none absolute opacity-95 drop-shadow-[0_6px_12px_rgba(0,0,0,0.7)]"
          style={{
            left: `${layout.reedsPond.x - layout.reedsPond.width / 2}px`,
            top: `${layout.reedsPond.y - layout.reedsPond.height / 2}px`,
            width: `${layout.reedsPond.width}px`,
            height: `${layout.reedsPond.height}px`,
            imageRendering: 'pixelated',
          }}
        />

        {/* Árbol cenital abrazando el borde inferior derecho del estanque */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/scene/tree.webp"
          alt=""
          draggable={false}
          width={layout.treePond.width}
          height={layout.treePond.height}
          className="scene-sway pointer-events-none absolute opacity-95 drop-shadow-[0_14px_26px_rgba(0,0,0,0.85)]"
          style={{
            left: `${layout.treePond.x - layout.treePond.width / 2}px`,
            top: `${layout.treePond.y - layout.treePond.height / 2}px`,
            width: `${layout.treePond.width}px`,
            height: `${layout.treePond.height}px`,
            imageRendering: 'pixelated',
            animationDuration: '6.4s',
          }}
        />

        {/* Partículas pixel-art: hojitas al rozar arbustos, semillas al comer y gotas del charco */}
        {particles
          .filter((pt) => pt.kind !== 'heart' && pt.kind !== 'z')
          .map((pt) => (
            <Particle key={pt.id} particle={pt} />
          ))}

        {/* Luciérnagas cian (acento #22d3ee) flotando muy sutilmente cerca de los bordes */}
        {fireflies.map((ff, idx) => (
          <span
            key={idx}
            className="scene-firefly pointer-events-none absolute h-[3px] w-[3px] rounded-full bg-[#67e8f9] shadow-[0_0_8px_2px_rgba(34,211,238,0.7)]"
            style={{
              left: `${ff.x}px`,
              top: `${ff.y}px`,
              animationDelay: ff.delay,
              ['--fx1' as string]: ff.fx1,
              ['--fy1' as string]: ff.fy1,
              ['--fx2' as string]: ff.fx2,
              ['--fy2' as string]: ff.fy2,
            }}
          />
        ))}
      </div>
    </>,
    document.body
  )
}
