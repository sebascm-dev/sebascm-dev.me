'use client'

// El ciervo de la portada. De vez en cuando pide turno al director de escena, mide el terreno y monta una visita
// (deer-visit.ts); mientras no hay ninguna no gasta nada, y three no se descarga hasta la primera.
// Se pinta como los patos: un único WebGL pequeño que se copia al lienzo de cada animal.

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import type { DuckSceneObjects } from './duck-ai'
import type { DeerWorld } from './deer'
import { DeerGround, type DeerScene, type Side } from './deer-ground'
import {
  applyDeerPose,
  createVoxelDeer,
  DEER_EYE_LEVEL,
  DEER_HALF_VIEW,
  DEER_REACH,
  DEER_SPRITE_PIXELS,
  DEER_SPRITE_SIZE,
  type DeerKind,
  type DeerPose,
} from './deer-model'
import { DeerVisit, forcedVisit, nextVisit, pickVisit, RETRY_WAIT } from './deer-visit'
import { groves } from './grove-store'
import { ensurePondDepth, getPondDepthSync, POND_MASK_SAMPLE_H, POND_MASK_SAMPLE_W } from './pond-assets'
import { riverStage } from './river-store'
import { cancelSceneFrame, isScenePaused, sceneFrame } from './scene-clock'
import { heroDirector } from './scene-director'
import { offsetBox, textBoxes } from './scene-measure'
import { scenePresence } from './scene-presence'
import { isSceneCovered } from './scene-ready'
import { useWideScene } from './use-wide-scene'

/** La misma cámara que los patos */
const CAMERA_ELEVATION = (74 * Math.PI) / 180
const CAMERA_DISTANCE = 14
const POND_ASPECT = 0.8
/** Por encima del agua y sus orillas, y por debajo de copas (z-25) y patos (z-39) */
const OVER_WATER = '24'
/** Si no hay más remedio que pasar junto al texto, por detrás de las letras (z-10) */
const UNDER_TEXT = '9'
/** Lo que se ve del Hero para que merezca la pena que venga */
const MIN_VISIBLE = 0.45
const TRUNK = 20
/** De obstáculo a copa: para los patos, un árbol es el 30 % de su dibujo, y la copa ocupa el 45 % */
const CROWN = 1.5
const FADE_MS = 300

interface HeroDeerLayerProps {
  getSpots: () => DuckSceneObjects | null
  /** Onda en el estanque, en coordenadas 0..1 */
  onRipple: (u: number, v: number, strength?: number) => void
  onSplash: (x: number, y: number) => void
  onHeart: (x: number, y: number) => void
}

const emptySubscribe = () => () => {}
const SLOTS: DeerKind[] = ['stag', 'fawn']

/** El terreno tal como está ahora mismo, en coordenadas del Hero */
function measureScene(hero: HTMLElement, spots: DuckSceneObjects): DeerScene {
  const element = hero.querySelector<HTMLElement>('[data-hero-pond]')
  const pond = element?.offsetWidth ? { ...offsetBox(hero, element), height: element.offsetWidth * POND_ASPECT } : null
  const status = hero.querySelector<HTMLElement>('[data-hero-status]')
  const depth = getPondDepthSync()
  const river = riverStage()
  const { home, nest, feeder, obstacles, bushes } = spots
  // La copa del árbol de la cigüeña está a ras de suelo (z-15): por ahí no se pasa. Por debajo de las demás, sí
  const stork = obstacles.filter(({ id }) => id === 'tree-nest')
  const trees = obstacles.filter(({ id }) => id.startsWith('tree') && id !== 'tree-nest')
  return {
    width: hero.offsetWidth,
    height: hero.offsetHeight,
    pond,
    isPondWater: (x, y) => {
      if (!pond || !depth) return false
      const col = Math.floor(((x - pond.left) / pond.width) * POND_MASK_SAMPLE_W)
      const row = Math.floor(((y - pond.top) / pond.height) * POND_MASK_SAMPLE_H)
      return col >= 0 && row >= 0 && col < POND_MASK_SAMPLE_W && row < POND_MASK_SAMPLE_H && depth[row * POND_MASK_SAMPLE_W + col] > 60
    },
    path: river?.path ?? null,
    texts: [
      ...textBoxes(hero),
      ...(status?.offsetWidth ? [offsetBox(hero, status)] : []),
      // Los rótulos de la gráfica
      ...(river?.clearings ?? []).map(({ x, y, radius }) => ({ left: x - radius / 2, top: y - radius / 4, width: radius, height: radius / 2 })),
    ],
    home: home ? { left: home.x - home.width / 2, top: home.y - home.height / 2, width: home.width, height: home.height } : null,
    slabs: groves().flatMap(({ pool, text }) => [pool, text]),
    solids: [
      ...trees.map(({ x, y }) => ({ x, y, radius: TRUNK })),
      ...stork.map(({ x, y, radius }) => ({ x, y, radius: radius * CROWN })),
      ...obstacles.filter(({ id }) => id.startsWith('rock')),
      ...bushes,
      ...(nest ? [nest] : []),
      ...(feeder ? [feeder] : []),
    ],
    crowns: trees.map(({ x, y, radius }) => ({ x, y, radius: radius * CROWN })),
  }
}

/** Con la página bajada, el borde de abajo del Hero queda a la vista: por ahí no puede aparecer nadie de la nada */
function openSides(hero: HTMLElement): Side[] {
  const { top, bottom } = hero.getBoundingClientRect()
  return ['left', 'right', ...(top > -40 ? (['top'] as const) : []), ...(bottom >= window.innerHeight - 4 ? (['bottom'] as const) : [])]
}

/** Parte del Hero que se ve (0..1) */
function visibleShare(hero: HTMLElement) {
  const { top, bottom, height } = hero.getBoundingClientRect()
  return height > 0 ? (Math.min(bottom, window.innerHeight) - Math.max(top, 0)) / height : 0
}

/** Pinta una pose en el lienzo que se le dé */
type Painter = { paint: (pose: DeerPose, canvas: HTMLCanvasElement) => void; dispose: () => void }

async function createPainter(): Promise<Painter> {
  const { DUCK_THREE: THREE } = await import('./duck-three')
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' })
  renderer.setPixelRatio(1)
  renderer.setSize(DEER_SPRITE_PIXELS, DEER_SPRITE_PIXELS, false)
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-DEER_HALF_VIEW, DEER_HALF_VIEW, DEER_HALF_VIEW, -DEER_HALF_VIEW, 0.1, 40)
  camera.position.set(0, DEER_EYE_LEVEL + CAMERA_DISTANCE * Math.sin(CAMERA_ELEVATION), CAMERA_DISTANCE * Math.cos(CAMERA_ELEVATION))
  camera.lookAt(0, DEER_EYE_LEVEL, 0)
  // Las mismas luces que los patos: están en el mismo prado
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b8da6, 1.55))
  const key = new THREE.DirectionalLight(0xffffff, 1.45)
  key.position.set(-4, 12, 5)
  const rim = new THREE.DirectionalLight(0x7dd3fc, 0.45)
  rim.position.set(6, 4, -6)
  scene.add(key, rim)

  const rigs = { stag: createVoxelDeer(THREE, 'stag'), fawn: createVoxelDeer(THREE, 'fawn') }
  scene.add(rigs.stag.root, rigs.fawn.root)
  // Compilar aparte evita que el primer dibujo pare la página
  await renderer.compileAsync(scene, camera)

  return {
    paint(pose, canvas) {
      const context = canvas.getContext('2d')
      if (!context) return
      for (const kind of SLOTS) rigs[kind].root.visible = kind === pose.kind
      applyDeerPose(rigs[pose.kind], pose)
      renderer.render(scene, camera)
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.drawImage(renderer.domElement, 0, 0)
    },
    dispose() {
      rigs.stag.dispose()
      rigs.fawn.dispose()
      renderer.dispose()
    },
  }
}

export default function HeroDeerLayer({ getSpots, onRipple, onSplash, onHeart }: HeroDeerLayerProps) {
  const reducedMotion = useReducedMotion()
  const wide = useWideScene()
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const active = hydrated && wide && !reducedMotion
  const frameRef = useRef<HTMLDivElement>(null)
  const canvasRefs = useRef<Partial<Record<DeerKind, HTMLCanvasElement | null>>>({})

  useEffect(() => {
    const hero = document.getElementById('hero')
    const frame = frameRef.current
    if (!active || !hero || !frame) return

    const forced = forcedVisit(window.location.search)
    let wait = forced ? 1 : nextVisit(Math.random, true)
    let painter: Promise<Painter | null> | null = null
    let disposed = false
    let isBusy = false
    let endVisit: (() => void) | null = null
    let pointer: { x: number; y: number } | null = null

    const show = (kind: DeerKind, isVisible: boolean) => {
      const canvas = canvasRefs.current[kind]
      if (canvas) canvas.style.opacity = isVisible ? '1' : '0'
    }

    const place = (pose: DeerPose, texts: DeerScene['texts']) => {
      const canvas = canvasRefs.current[pose.kind]
      if (!canvas) return null
      const half = DEER_SPRITE_SIZE / 2
      canvas.style.transform = `translate3d(${Math.round(pose.x - half)}px, ${Math.round(pose.y - half)}px, 0)`
      const reach = DEER_REACH[pose.kind]
      const isOnText = texts.some(
        ({ left, top, width, height }) =>
          pose.x > left - reach && pose.x < left + width + reach && pose.y > top - reach && pose.y < top + height + reach
      )
      const layer = isOnText ? UNDER_TEXT : OVER_WATER
      if (canvas.style.zIndex !== layer) canvas.style.zIndex = layer
      show(pose.kind, true)
      return canvas
    }

    const start = async () => {
      const spots = getSpots()
      if (!spots || !riverStage()) return RETRY_WAIT
      const release = heroDirector.request('deer')
      if (!release) return RETRY_WAIT
      try {
        painter ??= createPainter().catch(() => null)
        const [made] = await Promise.all([painter, ensurePondDepth()])
        // Sin WebGL no hay ciervo, pero la portada sigue
        if (disposed || !made) return Infinity
        const scene = measureScene(hero, spots)
        const kind = forced && forced !== 'any' ? forced : pickVisit(Math.random)
        const visit = DeerVisit.plan(new DeerGround(scene), kind, openSides(hero))
        if (!visit) return RETRY_WAIT
        frame.style.height = `${scene.height}px`
        await run(visit, scene, made.paint)
        return forced ? 3 : nextVisit(Math.random)
      } finally {
        release()
      }
    }

    /** Anima la visita hasta que se van todos o algo la corta */
    const run = (visit: DeerVisit, scene: DeerScene, paint: Painter['paint']) =>
      new Promise<void>((resolve) => {
        const { pond } = scene
        const world: DeerWorld = {
          pointer: null,
          ducks: [],
          onSip: (x, y) => pond && onRipple((x - pond.left) / pond.width, (y - pond.top) / pond.height, 0.55),
          onDrip: (x, y) => onSplash(x, y),
          onHeart: (x, y) => onHeart(x, y),
        }
        let rafId = 0
        let last = performance.now()

        const finish = () => {
          cancelSceneFrame(rafId)
          endVisit = null
          scenePresence.deer = []
          SLOTS.forEach((kind) => show(kind, false))
          resolve()
        }
        endVisit = finish

        const draw = (now: number) => {
          // Con tope: al volver a la pestaña o de una ficha, cada uno sigue donde estaba
          const dt = Math.min(0.05, Math.max(0, now - last) / 1000)
          last = now
          const scroll = window.scrollY
          world.pointer = pointer && { x: pointer.x, y: pointer.y + scroll }
          world.ducks = scenePresence.ducks.map(({ x, y }) => ({ x, y: y + scroll }))
          const poses = visit.step(dt, world)
          if (!poses) return finish()
          const isInView = scroll < scene.height
          for (const pose of poses) {
            const canvas = place(pose, scene.texts)
            if (canvas && isInView) paint(pose, canvas)
          }
          scenePresence.deer = poses.flatMap(({ kind, x, y, heading }) => [
            { x, y: y - scroll },
            { x: x + Math.sin(heading) * DEER_REACH[kind], y: y + Math.cos(heading) * DEER_REACH[kind] - scroll },
          ])
          rafId = sceneFrame(draw)
        }
        rafId = sceneFrame(draw)
      })

    // Entre visita y visita basta un reloj de segundo en segundo, que solo cuenta si hay quien lo vea
    const timer = window.setInterval(() => {
      if (isBusy || document.hidden || isScenePaused() || isSceneCovered() || visibleShare(hero) < MIN_VISIBLE) return
      wait -= 1
      if (wait > 0) return
      isBusy = true
      void start().then((next) => {
        wait = next
        isBusy = false
      })
    }, 1000)

    const onMove = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY }
    }
    const onLeave = () => {
      pointer = null
    }
    // Al cambiar de tamaño se recoloca toda la escena: el camino que llevaba ya no vale
    let width = window.innerWidth
    const onResize = () => {
      if (window.innerWidth === width) return
      width = window.innerWidth
      endVisit?.()
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      disposed = true
      window.clearInterval(timer)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('resize', onResize)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      endVisit?.()
      void painter?.then((made) => made?.dispose())
    }
  }, [active, getSpots, onRipple, onSplash, onHeart])

  if (!active) return null

  // El marco no crea capa propia (sin z-index): cada ciervo elige altura entre el agua, las letras y las copas
  return createPortal(
    <div ref={frameRef} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 w-full select-none overflow-hidden">
      {SLOTS.map((kind) => (
        <canvas
          key={kind}
          ref={(node) => {
            canvasRefs.current[kind] = node
          }}
          data-testid="hero-deer"
          width={DEER_SPRITE_PIXELS}
          height={DEER_SPRITE_PIXELS}
          className="absolute left-0 top-0 max-w-none will-change-transform"
          style={{
            width: DEER_SPRITE_SIZE,
            height: DEER_SPRITE_SIZE,
            opacity: 0,
            transition: `opacity ${FADE_MS}ms`,
            imageRendering: 'pixelated',
          }}
        />
      ))}
    </div>,
    document.body
  )
}
