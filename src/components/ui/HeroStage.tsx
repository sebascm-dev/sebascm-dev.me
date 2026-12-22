'use client'

// Escenario fijo del ecosistema: el charco y el árbol con el nido de la cigüeña.

import { useEffect, useSyncExternalStore } from 'react'
import { SCENE_MIN_WIDTH, STORK_SIZE, type computeStage } from './scene-stage'
import { storkNest } from './stork-nest'

const PIXELATED = { imageRendering: 'pixelated' as const }

export default function HeroStage({
  stage,
  perch,
  viewportWidth,
}: {
  /** Piezas en coordenadas del Hero, sin scroll */
  stage: ReturnType<typeof computeStage>
  /** Nido de la cigüeña en coordenadas de pantalla: de ahí despega */
  perch: { x: number; y: number }
  viewportWidth: number
}) {
  const { tree, stork, puddle } = stage
  const atHome = useSyncExternalStore(storkNest.subscribe, () => storkNest.atHome, () => true)

  useEffect(() => {
    storkNest.setPerch(viewportWidth >= SCENE_MIN_WIDTH ? { x: perch.x, y: perch.y } : null)
    return () => storkNest.setPerch(null)
  }, [perch.x, perch.y, viewportWidth])

  return (
    <>
      <span
        data-testid="hero-puddle"
        aria-hidden="true"
        className="scene-puddle pointer-events-none absolute"
        style={{
          ...PIXELATED,
          left: puddle.x - puddle.width / 2,
          top: puddle.y - puddle.height / 2,
          width: puddle.width,
          height: puddle.height,
          backgroundImage: 'url(/images/scene/puddle.webp)',
          backgroundSize: `${puddle.width * 4}px ${puddle.height}px`,
          ['--sheet' as string]: `${-puddle.width * 4}px`,
        }}
      />

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        data-testid="hero-tree-nest"
        src="/images/scene/tree-nest.webp"
        alt=""
        aria-hidden="true"
        draggable={false}
        width={tree.width}
        height={tree.height}
        className="pointer-events-none absolute drop-shadow-[0_14px_26px_rgba(0,0,0,0.85)]"
        style={{
          ...PIXELATED,
          left: tree.x - tree.width / 2,
          top: tree.y - tree.height / 2,
          width: tree.width,
          height: tree.height,
        }}
      />

      {atHome && (
        <span
          data-testid="hero-stork"
          aria-hidden="true"
          className="scene-stork pointer-events-none absolute"
          style={{
            ...PIXELATED,
            left: stork.x - STORK_SIZE / 2,
            top: stork.y - STORK_SIZE / 2,
            width: STORK_SIZE,
            height: STORK_SIZE,
            backgroundImage: 'url(/images/scene/stork-sit.webp)',
            backgroundSize: `${STORK_SIZE * 4}px ${STORK_SIZE}px`,
          }}
        />
      )}
    </>
  )
}
