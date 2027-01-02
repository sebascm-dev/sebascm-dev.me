'use client'

// La tortuga de la portada. Como los patos y el ciervo, es un modelo voxel que se pinta en un lienzo pequeño que se
// mueve con la página. Qué hace lo decide turtle.ts; aquí se le cuenta qué tiene alrededor.

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { BEDTIME } from './day-clock'
import type { DuckSceneObjects } from './duck-ai'
import { groveBox } from './grove-layout'
import { groves } from './grove-store'
import { ensurePondDepth, isPondWaterAt } from './pond-assets'
import { documentRiver, heroRiver } from './river-store'
import { cancelSceneFrame, sceneFrame } from './scene-clock'
import { releaseWebGLContext } from './gl-program'
import { offsetBox, textBoxes } from './scene-measure'
import { scenePresence, type PresencePoint } from './scene-presence'
import { onSceneUncovered } from './scene-ready'
import { sceneSky } from './scene-sky'
import { Turtle, type TurtleWorld } from './turtle'
import {
  applyTurtlePose,
  createVoxelTurtle,
  TURTLE_EYE_LEVEL,
  TURTLE_HALF_VIEW,
  TURTLE_SPRITE_PIXELS,
  TURTLE_SPRITE_SIZE,
} from './turtle-model'
import { useWideScene } from './use-wide-scene'
import { createVoxelScene } from './voxel-scene'

/** Lo que ocupa con las patas fuera, y el sitio que deja hasta el agua y los proyectos */
const BODY = 24
/** Las piedras que rodean el estanque */
const STONES = 34
const POND_ASPECT = 0.8
const FADE_MS = 300
/** Tope a 30 fps para el modelo voxel 3D de la tortuga */
const TURTLE_FRAME_MS = 1000 / 30
/** Caché breve de geometría del Hero para no medir textBoxes/Range cientos de veces en un mismo fotograma */
const GROUND_CACHE_MS = 500

interface HeroTurtleProps {
  getSpots: () => DuckSceneObjects | null
  /** Suelta una «z» mientras duerme, en coordenadas del documento */
  onDream: (x: number, y: number) => void
}

const emptySubscribe = () => () => {}

interface Box {
  left: number
  top: number
  width: number
  height: number
}

const touches = ({ left, top, width, height }: Box, x: number, y: number) =>
  x + BODY > left && x - BODY < left + width && y + BODY > top && y - BODY < top + height

/** Tierra firme: ni agua, ni textos, ni proyectos, ni fuera de la pantalla */
function createGroundChecker(hero: HTMLElement) {
  let cachedAt = -Infinity
  let width = 0
  let height = 0
  let pond: Box | null = null
  let blocked: Box[] = []
  const river = documentRiver(heroRiver)

  const refresh = () => {
    const now = performance.now()
    if (now - cachedAt < GROUND_CACHE_MS) return
    cachedAt = now
    width = hero.offsetWidth
    height = hero.offsetHeight
    const element = hero.querySelector<HTMLElement>('[data-hero-pond]')
    pond = element?.offsetWidth ? { ...offsetBox(hero, element), height: element.offsetWidth * POND_ASPECT } : null
    blocked = [...textBoxes(hero), ...groves().map(groveBox)]
  }

  return (x: number, y: number): boolean => {
    refresh()
    if (x + BODY > width || y + BODY > height) return false
    for (let i = 0; i < 8; i++) {
      const [cos, sin] = [Math.cos((i / 8) * Math.PI * 2), Math.sin((i / 8) * Math.PI * 2)]
      if (river.sample(x + cos * BODY, y + sin * BODY)) return false
      if (pond && isPondWaterAt(pond, x + cos * (BODY + STONES), y + sin * (BODY + STONES))) return false
    }
    return !blocked.some((box) => touches(box, x, y))
  }
}

export default function HeroTurtle({ getSpots, onDream }: HeroTurtleProps) {
  const reducedMotion = useReducedMotion()
  const wide = useWideScene()
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const active = hydrated && wide && !reducedMotion
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const hero = document.getElementById('hero')
    if (!active || !canvas || !hero) return
    let disposed = false
    let rafId = 0
    let cleanup: (() => void) | null = null
    let pointer: PresencePoint | null = null

    const onMove = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY }
    }
    const onLeave = () => {
      pointer = null
    }

    const isFree = createGroundChecker(hero)
    const readWorld = (): TurtleWorld => {
      const scroll = window.scrollY
      const lower = ({ x, y }: PresencePoint) => ({ x, y: y + scroll })
      return {
        rock: getSpots()?.turtleRock ?? null,
        neighbours: [...scenePresence.ducks, ...scenePresence.deer].map(lower),
        pointer: pointer && lower(pointer),
        isFree,
        isNight: sceneSky.night >= BEDTIME,
        onDream,
      }
    }

    const start = async () => {
      const [{ DUCK_THREE: THREE }] = await Promise.all([import('./duck-three'), ensurePondDepth()])
      if (disposed) return
      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' })
      renderer.setPixelRatio(1)
      renderer.setSize(TURTLE_SPRITE_PIXELS, TURTLE_SPRITE_PIXELS, false)
      renderer.setClearColor(0x000000, 0)
      const { scene, camera } = createVoxelScene(THREE, TURTLE_HALF_VIEW, TURTLE_EYE_LEVEL)
      const rig = createVoxelTurtle(THREE)
      scene.add(rig.root)
      cleanup = () => {
        rig.dispose()
        renderer.dispose()
        releaseWebGLContext(renderer.getContext(), canvas)
      }
      // Compilar aparte evita que el primer dibujo pare la página
      await renderer.compileAsync(scene, camera)
      if (disposed) return

      const turtle = new Turtle()
      let last = performance.now()
      let lastDraw = -Infinity
      const draw = (now: number) => {
        rafId = sceneFrame(draw)
        if (now - lastDraw < TURTLE_FRAME_MS - 3) return
        lastDraw = now
        // Con tope: al volver a la pestaña o de una ficha, sigue donde estaba
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
        last = now
        const world = readWorld()
        // Con la página bajada no la ve nadie: se queda como está
        if (world.rock && window.scrollY > world.rock.y + TURTLE_SPRITE_SIZE * 2) return
        const pose = turtle.step(dt, world)
        canvas.style.opacity = pose ? '1' : '0'
        if (!pose) return
        const half = TURTLE_SPRITE_SIZE / 2
        canvas.style.transform = `translate3d(${Math.round(pose.x - half)}px, ${Math.round(pose.y - half)}px, 0)`
        applyTurtlePose(rig, pose)
        renderer.render(scene, camera)
      }
      rafId = sceneFrame(draw)
    }

    const cancelUncover = onSceneUncovered(() => {
      // Sin WebGL no hay tortuga, pero la portada sigue
      if (!disposed) void start().catch(() => {})
    })
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      disposed = true
      cancelUncover()
      cancelSceneFrame(rafId)
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      cleanup?.()
    }
  }, [active, getSpots, onDream])

  if (!active) return null

  // Por encima de las pozas de proyecto (z-12) y de su roca (z-15), y por debajo de copas, patos y ciervos
  return createPortal(
    <canvas
      ref={canvasRef}
      data-testid="hero-turtle"
      data-hero-portal=""
      width={TURTLE_SPRITE_PIXELS}
      height={TURTLE_SPRITE_PIXELS}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-[16] max-w-none select-none will-change-transform"
      style={{
        width: TURTLE_SPRITE_SIZE,
        height: TURTLE_SPRITE_SIZE,
        opacity: 0,
        transition: `opacity ${FADE_MS}ms`,
        imageRendering: 'pixelated',
      }}
    />,
    document.body
  )
}
