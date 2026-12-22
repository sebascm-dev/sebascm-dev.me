'use client'

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import type { DuckCrumb, DuckSceneObjects, PondRect } from './duck-ai'

export interface SceneParticle {
  id: number
  x: number
  y: number
  dx: number
  dy: number
  rot: number
  kind: 'leaf' | 'seed'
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
  onFeederClick: (x: number, y: number) => void
  onBushClick: (id: string, x: number, y: number) => void
}

const emptySubscribe = () => () => {}

/**
 * Calcula las posiciones de todos los elementos naturales del Hero en función del viewport
 * y del estanque real, enmarcando los bordes sin invadir nunca el texto ni la gráfica.
 */
export function computeSceneLayout(viewport: { width: number; height: number }, pondRect: PondRect | null) {
  const vw = Math.max(1280, viewport.width)
  const vh = Math.max(700, viewport.height)
  const pond = pondRect && pondRect.width > 0
    ? pondRect
    : { left: vw - 452, top: 0, width: 420, height: 336 }

  // El bloque de texto central mide max-w-5xl (1024px) + px-6 (24px): calculamos su borde izquierdo real
  const heroTextLeft = Math.max(24, (vw - 1024) / 2 + 24)
  const leftZoneX = Math.round(Math.min(116, Math.max(56, heroTextLeft * 0.44)))
  const feederY = Math.round(vh * 0.49)

  const treePond = {
    id: 'tree-pond',
    x: Math.round(pond.left + pond.width * 0.95),
    y: Math.round(pond.top + pond.height * 0.84),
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
    width: 34,
    height: 28,
    rot: -12,
  }

  const lilypad2 = {
    x: Math.round(pond.left + pond.width * 0.67),
    y: Math.round(pond.top + pond.height * 0.74),
    width: 24,
    height: 20,
    rot: 138,
  }

  const rightClusterY = Math.round(Math.max(pond.top + pond.height + 104, vh * 0.52))
  const rockRight = {
    id: 'rock-right',
    x: Math.round(vw - 48),
    y: rightClusterY,
    width: 64,
    height: 46,
    radius: 26,
  }

  const bushRight = {
    id: 'bush-right',
    x: Math.round(vw - 92),
    y: rightClusterY + 34,
    width: 60,
    height: 54,
    radius: 25,
  }

  // Estación del comedero en el margen izquierdo despejado (vista cenital 90°)
  const feeder = {
    x: leftZoneX,
    y: feederY,
    width: 82,
    height: 58,
    radius: 32,
  }

  const bushLeft = {
    id: 'bush-left',
    x: Math.max(36, leftZoneX - 24),
    y: feederY - 72,
    width: 60,
    height: 54,
    radius: 25,
  }

  const rockLeft = {
    id: 'rock-left',
    x: leftZoneX + 34,
    y: feederY + 48,
    width: 48,
    height: 40,
    radius: 19,
  }

  const grassBottomLeft = {
    x: Math.max(34, leftZoneX - 18),
    y: Math.round(vh - 88),
    width: 46,
    height: 46,
  }

  const objects: DuckSceneObjects = {
    feeder: { x: feeder.x, y: feeder.y, radius: feeder.radius },
    obstacles: [
      { id: treePond.id, x: treePond.x, y: treePond.y, radius: treePond.radius },
      { id: rockRight.id, x: rockRight.x, y: rockRight.y, radius: rockRight.radius },
      { id: rockLeft.id, x: rockLeft.x, y: rockLeft.y, radius: rockLeft.radius },
    ],
    bushes: [
      { id: bushPondLeft.id, x: bushPondLeft.x, y: bushPondLeft.y, radius: bushPondLeft.radius },
      { id: bushRight.id, x: bushRight.x, y: bushRight.y, radius: bushRight.radius },
      { id: bushLeft.id, x: bushLeft.x, y: bushLeft.y, radius: bushLeft.radius },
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
    feeder,
    bushLeft,
    rockLeft,
    grassBottomLeft,
    objects,
  }
}

/**
 * Escena natural pixel-art alrededor del Hero:
 * - Comedero de madera interactivo a la izquierda (clic para rellenar y llamar al pato).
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
  onFeederClick,
  onBushClick,
}: HeroNatureSceneProps) {
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const layout = useMemo(() => computeSceneLayout(viewport, pondRect), [viewport, pondRect])

  useEffect(() => {
    onSceneLayout(layout.objects)
  }, [layout.objects, onSceneLayout])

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

  const bushes = [layout.bushPondLeft, layout.bushRight, layout.bushLeft]

  return createPortal(
    <>
      {/* Capa inferior de escena (z-15): huellas húmedas, migas, rocas, comedero y arbustos */}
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

        {/* Mata de hierba con florecitas cian cerca del badge inferior izquierdo */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/scene/grass.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          width={layout.grassBottomLeft.width}
          height={layout.grassBottomLeft.height}
          className="scene-sway pointer-events-none absolute opacity-80 drop-shadow-[0_6px_12px_rgba(0,0,0,0.7)]"
          style={{
            left: `${layout.grassBottomLeft.x - layout.grassBottomLeft.width / 2}px`,
            top: `${layout.grassBottomLeft.y - layout.grassBottomLeft.height / 2}px`,
            width: `${layout.grassBottomLeft.width}px`,
            height: `${layout.grassBottomLeft.height}px`,
            imageRendering: 'pixelated',
          }}
        />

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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/scene/rock-cluster.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          width={layout.rockLeft.width}
          height={layout.rockLeft.height}
          className="pointer-events-none absolute opacity-90 drop-shadow-[0_8px_14px_rgba(0,0,0,0.75)]"
          style={{
            left: `${layout.rockLeft.x - layout.rockLeft.width / 2}px`,
            top: `${layout.rockLeft.y - layout.rockLeft.height / 2}px`,
            width: `${layout.rockLeft.width}px`,
            height: `${layout.rockLeft.height}px`,
            transform: 'rotate(138deg)',
            imageRendering: 'pixelated',
          }}
        />

        {/* Comedero de madera con semillas doradas (clic para agitar y llamar al pato a comer) */}
        <button
          type="button"
          data-testid="hero-duck-feeder"
          data-cursor="pointer"
          title="Comedero del pato — haz clic para llamarlo a comer"
          aria-label="Comedero del pato — haz clic para rellenar semillas y llamarlo a comer"
          onClick={(event) => {
            event.stopPropagation()
            onFeederClick(layout.feeder.x, layout.feeder.y)
          }}
          className="pointer-events-auto absolute transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none"
          style={{
            left: `${layout.feeder.x - layout.feeder.width / 2}px`,
            top: `${layout.feeder.y - layout.feeder.height / 2}px`,
            width: `${layout.feeder.width}px`,
            height: `${layout.feeder.height}px`,
          }}
        >
          {/* Halo cálido súper tenue bajo el comedero */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 rounded-full blur-xl"
            style={{
              background: 'radial-gradient(circle, rgba(245, 158, 11, 0.14) 0%, transparent 72%)',
            }}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={`feeder-${feederTick}`}
            src="/images/scene/feeder.webp"
            alt=""
            aria-hidden="true"
            draggable={false}
            width={layout.feeder.width}
            height={layout.feeder.height}
            className={`pointer-events-none relative block h-full w-full drop-shadow-[0_10px_18px_rgba(0,0,0,0.82)] ${
              feederTick > 0 ? 'scene-feeder-pop' : ''
            }`}
            style={{ imageRendering: 'pixelated' }}
          />
        </button>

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

        {/* Partículas pixel-art: hojitas verdes al rozar arbustos y semillitas doradas al comer */}
        {particles.map((pt) => (
          <span
            key={pt.id}
            className="scene-particle pointer-events-none absolute block"
            style={{
              left: `${pt.x}px`,
              top: `${pt.y}px`,
              width: pt.kind === 'leaf' ? '6px' : '4px',
              height: pt.kind === 'leaf' ? '4px' : '4px',
              backgroundColor: pt.kind === 'leaf' ? '#4d9e57' : '#facc15',
              boxShadow:
                pt.kind === 'leaf'
                  ? '0 0 0 1px #1e3d28'
                  : '0 0 0 1px #78350f',
              ['--dx' as string]: `${pt.dx}px`,
              ['--dy' as string]: `${pt.dy}px`,
              ['--rot' as string]: `${pt.rot}deg`,
            }}
          />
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
