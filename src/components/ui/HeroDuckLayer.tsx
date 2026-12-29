'use client'

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { cancelSceneFrame, sceneFrame } from './scene-clock'
import { useWideScene } from './use-wide-scene'
import {
  DuckController,
  createEllipticalNavGrid,
  type DuckCrumb,
  type DuckPose,
  type DuckSceneObjects,
  type PondRect,
  type WaterNavGrid,
} from './duck-ai'
import { applyDuckPose, createVoxelDuck, createVoxelDuckling } from './duck-model'
import { DucklingBrood, DUCKLING_COUNT } from './ducklings'
import { playDuckQuack } from './duck-sound'
import { documentRiver, heroRiver } from './river-store'
import { heroDirector } from './scene-director'
import { heroCritters } from './critter-layer'
import { Fox, FoxSchedule } from './fox'
import { isBedtime } from './day-clock'
import { onSceneUncovered, sceneReady } from './scene-ready'
import { sceneSky } from './scene-sky'
import { FamilyCare } from './family-care'
import { storkNest } from './stork-nest'
import { scenePresence } from './scene-presence'

/** Lienzo local pixel-art del pato: 56×56 internos escalados exactamente a 2× (112×112 px CSS) */
const SPRITE_PIXELS = 56
const SPRITE_CSS_SIZE = 112
const HALF_VIEW = 1.38
/** Vista cenital (74°): coincide con la inclinación del estanque en cualquier punto de la pantalla */
const CAMERA_ELEVATION_RAD = (74 * Math.PI) / 180
const CAMERA_DISTANCE = 14
const DRAG_THRESHOLD_PX = 5
const HOLD_TO_GRAB_MS = 140
/** Tamaño de cada cría respecto a la madre */
const DUCKLING_SCALE = 0.75
const DUCKLING_SLOTS = Array.from({ length: DUCKLING_COUNT }, (_, i) => i)
/** A esta distancia mamá ya ha recuperado a la que se escapaba */
const CATCH_REACH = 46
/** Antes de esto aún no se ha alejado: no cuenta como recuperada */
const CATCH_AFTER = 1.6
/** Cada cuánto suelta una «z» mamá dormida */
const MOM_DREAM_EVERY = 3.2

const emptySubscribe = () => () => {}

// Los patos viven en coordenadas del documento, para moverse con la página al hacer scroll
const toPage = (clientY: number) => clientY + window.scrollY
const onPage = <P extends { y: number }>(point: P): P => ({ ...point, y: toPage(point.y) })
const onScreen = <P extends { y: number }>(point: P): P => ({ ...point, y: point.y - window.scrollY })

export interface HeroDuckHandle {
  setNavGrid: (nav: WaterNavGrid) => void
  setSceneObjects: (objects: DuckSceneObjects) => void
  handlePondClick: (clientX: number, clientY: number) => boolean
  callToFeeder: () => boolean
  addCrumb: (clientX: number, clientY: number) => DuckCrumb
}

interface HeroDuckLayerProps {
  getPondRect: () => PondRect | null
  onRipple: (u: number, v: number, strength: number) => void
  onFootprint?: (x: number, y: number, heading: number) => void
  onBushRustle?: (id: string, x: number, y: number) => void
  onEatPeck?: (x: number, y: number) => void
  onCrumbEaten?: (id: number) => void
  /** Chapoteo de una cría en el charco */
  onSplash?: (x: number, y: number) => void
  /** Momento tierno: comida compartida o cría recuperada */
  onHeart?: (x: number, y: number) => void
  /** Una cría dormida */
  onDream?: (x: number, y: number) => void
}

/**
 * Pato 3D blanco en vista cenital pixel-art que pasea libremente por toda la pantalla:
 * - Usa un lienzo WebGL local de 56×56 px movido por `translate3d` (~0,05 ms por frame, 0 re-renders).
 * - Solo el asa centrada sobre el pato recibe eventos de puntero, dejando intacto el resto de la web.
 * - Clic rápido = «cuac» + aleteo; mantener o arrastrar = agarrarlo y soltarlo donde quieras.
 */
const HeroDuckLayer = forwardRef<HeroDuckHandle, HeroDuckLayerProps>(function HeroDuckLayer(
  { getPondRect, onRipple, onFootprint, onBushRustle, onEatPeck, onCrumbEaten, onSplash, onHeart, onDream },
  ref
) {
  const reducedMotion = useReducedMotion()
  const wide = useWideScene()
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const spriteRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  const ducklingRefs = useRef<(HTMLCanvasElement | null)[]>([])
  const [brood] = useState(() => new DucklingBrood())
  const [care] = useState(() => new FamilyCare())
  const [foxSchedule] = useState(() => new FoxSchedule())
  const [grabbing, setGrabbing] = useState(false)

  const callbacksRef = useRef({
    getPondRect,
    onRipple,
    onFootprint,
    onBushRustle,
    onEatPeck,
    onCrumbEaten,
    onSplash,
    onHeart,
    onDream,
  })
  const renderOnceRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    callbacksRef.current = {
      getPondRect,
      onRipple,
      onFootprint,
      onBushRustle,
      onEatPeck,
      onCrumbEaten,
      onSplash,
      onHeart,
      onDream,
    }
  }, [getPondRect, onRipple, onFootprint, onBushRustle, onEatPeck, onCrumbEaten, onSplash, onHeart, onDream])

  const [controller] = useState(
    () =>
      new DuckController({
        nav: createEllipticalNavGrid(),
        river: documentRiver(heroRiver),
        requestTurn: () => heroDirector.request('family'),
        bedtime: () => isBedtime(window.location.search),
        onAffection: (x, y) => callbacksRef.current.onHeart?.(x, y),
        onRipple: (u, v, strength) => callbacksRef.current.onRipple(u, v, strength),
        onQuack: () => playDuckQuack(),
        onFootprint: (x, y, heading) => callbacksRef.current.onFootprint?.(x, y, heading),
        onBushRustle: (id, x, y) => callbacksRef.current.onBushRustle?.(id, x, y),
        onEatPeck: (x, y) => callbacksRef.current.onEatPeck?.(x, y),
        onCrumbEaten: (id) => callbacksRef.current.onCrumbEaten?.(id),
      })
  )

  // Estado mutable del gesto de agarre (evita cierres obsoletos y re-renders por frame)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    lastX: number
    lastY: number
    active: boolean
    holdTimer: number | null
    detachWindow: () => void
  } | null>(null)

  useImperativeHandle(
    ref,
    () => ({
      setNavGrid: (nav) => controller.setNavGrid(nav),
      setSceneObjects: (objects) => {
        controller.setSceneObjects(objects)
        // Sin animación no hay siguiente fotograma que las lleve a casa
        if (reducedMotion) renderOnceRef.current?.()
      },
      handlePondClick: (clientX, clientY) => controller.handlePondClick(clientX, toPage(clientY)),
      callToFeeder: () => controller.callToFeeder(),
      addCrumb: (clientX, clientY) => controller.addCrumb(clientX, toPage(clientY)),
    }),
    [controller, reducedMotion]
  )

  useEffect(() => {
    // En pantallas estrechas la escena no se ve: ni se descarga three ni se simula nada
    if (!hydrated || !wide) return
    const canvas = canvasRef.current
    const sprite = spriteRef.current
    if (!canvas || !sprite) return

    let disposed = false
    let rafId = 0
    let cleanupThree: (() => void) | null = null
    let fox: Fox | null = null
    let removeFox: (() => void) | null = null
    let momDream = 0
    // `?zorro=1` lo trae enseguida, sea la hora que sea, para probar
    const foxForced = new URLSearchParams(window.location.search).has('zorro')

    const syncEnvironment = () => {
      const pond = callbacksRef.current.getPondRect()
      controller.setEnvironment(window.innerWidth, window.innerHeight, pond && { ...pond, top: toPage(pond.top) })
    }
    syncEnvironment()

    // Al hacer scroll el cursor no se mueve, pero lo que tiene debajo sí
    let pointer: { x: number; y: number } | null = null
    const sendPointer = () => controller.setPointer(pointer?.x ?? null, pointer && toPage(pointer.y))
    const onWindowPointerMove = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY }
      sendPointer()
    }
    const onWindowPointerLeave = () => {
      pointer = null
      sendPointer()
    }

    window.addEventListener('resize', syncEnvironment, { passive: true })
    window.addEventListener('scroll', sendPointer, { passive: true })
    window.addEventListener('pointermove', onWindowPointerMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onWindowPointerLeave, { passive: true })

    const cancelUncover = onSceneUncovered(() => {
      if (disposed) return
      import('./duck-three')
      .then(async ({ DUCK_THREE: THREE }) => {
        if (disposed) return

        let renderer: InstanceType<typeof THREE.WebGLRenderer>
        try {
          renderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: false,
            powerPreference: 'low-power',
          })
        } catch {
          return
        }

        renderer.setPixelRatio(1)
        renderer.setSize(SPRITE_PIXELS, SPRITE_PIXELS, false)
        renderer.localClippingEnabled = true
        renderer.setClearColor(0x000000, 0)

        const scene = new THREE.Scene()

        // Proyección ortográfica cenital centrada en el pato: mismo ángulo 74° en toda la pantalla
        const sinElev = Math.sin(CAMERA_ELEVATION_RAD)
        const cosElev = Math.cos(CAMERA_ELEVATION_RAD)
        const camera = new THREE.OrthographicCamera(
          -HALF_VIEW,
          HALF_VIEW,
          HALF_VIEW,
          -HALF_VIEW,
          0.1,
          40
        )
        camera.position.set(0, 0.24 + CAMERA_DISTANCE * sinElev, CAMERA_DISTANCE * cosElev)
        camera.lookAt(0, 0.24, 0)

        // Iluminación calibrada para blanco nieve luminoso manteniendo relieve 3D en alas y flancos
        const hemi = new THREE.HemisphereLight(0xffffff, 0x6b8da6, 1.55)
        scene.add(hemi)

        const keyLight = new THREE.DirectionalLight(0xffffff, 1.45)
        keyLight.position.set(-4, 12, 5)
        scene.add(keyLight)

        const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.45)
        rimLight.position.set(6, 4, -6)
        scene.add(rimLight)

        // Plano de agua (y >= 0): se activa gradualmente al entrar en el estanque y se quita en tierra o al agarrarlo
        const waterClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
        const rig = createVoxelDuck(THREE, waterClipPlane)
        scene.add(rig.root)

        // Un único modelo de cría que se vuelve a posar para cada patito; el grupo lo empequeñece
        const babyRig = createVoxelDuckling(THREE, waterClipPlane)
        const baby = new THREE.Group()
        baby.scale.setScalar(DUCKLING_SCALE)
        baby.add(babyRig.root)
        scene.add(baby)

        // Compilar aparte evita que el primer dibujo pare la página
        await renderer.compileAsync(scene, camera)
        if (disposed) return renderer.dispose()

        let lastTime = performance.now()
        let envTick = 0

        const renderModel = (model: typeof rig, pose: DuckPose) => {
          const clipActive =
            pose.waterBlend > 0.08 && pose.state !== 'grabbed' && pose.state !== 'falling'
          renderer.localClippingEnabled = clipActive
          if (clipActive) {
            waterClipPlane.constant = (1 - pose.waterBlend) * 0.55
          }

          applyDuckPose(model, pose)
          renderer.render(scene, camera)
        }

        const moveTo = (element: HTMLElement, pose: DuckPose) => {
          const tx = Math.round(pose.x - SPRITE_CSS_SIZE / 2)
          const ty = Math.round(pose.y - SPRITE_CSS_SIZE / 2)
          element.style.transform = `translate3d(${tx}px, ${ty}px, 0)`
        }

        /** De noche, de vez en cuando, un zorro ronda el nido */
        const visitFox = (dt: number, nest: { x: number; y: number } | null) => {
          const active = nest !== null && (foxForced || isBedtime(window.location.search))
          if (fox || !foxSchedule.due(dt, active, foxForced) || !nest) return
          const release = heroDirector.request('fox')
          if (!release) return foxSchedule.retry()
          const visitor = new Fox(nest, () => {
            release()
            fox = null
          })
          fox = visitor
          // Los animales pequeños se pintan sobre la ventana
          removeFox = heroCritters.add({
            step: (dt) => visitor.step(dt)?.map(onScreen) ?? null,
            onDone: visitor.onDone,
          })
        }

        const renderPose = (dt: number) => {
          const pose = controller.update(dt)

          momDream -= dt
          if ((pose.sleep ?? 0) > 0.9 && momDream <= 0) {
            momDream = MOM_DREAM_EVERY
            callbacksRef.current.onDream?.(pose.x + 18, pose.y - 26)
          }

          // Primero las crías: cada una se copia a su lienzo antes de pintar encima la siguiente
          rig.root.visible = false
          baby.visible = true
          const family = controller.familyScene()
          const chicks = brood.update(dt, pose, (x, y) => controller.checkInWater(x, y), {
            ...family,
            butterfly: scenePresence.butterfly && onPage(scenePresence.butterfly),
            onSplash: (x, y) => callbacksRef.current.onSplash?.(x, y),
            onDream: (x, y) => callbacksRef.current.onDream?.(x, y),
          })
          chicks.forEach((ducklingPose, i) => {
            const target = ducklingRefs.current[i]
            const context = target?.getContext('2d')
            if (!target || !context) return
            renderModel(babyRig, ducklingPose)
            context.clearRect(0, 0, SPRITE_PIXELS, SPRITE_PIXELS)
            context.drawImage(canvas, 0, 0)
            moveTo(target, ducklingPose)
          })

          scenePresence.ducks = [pose, ...chicks].map(({ x, y }) => onScreen({ x, y }))

          // Mimos: recuperar a la fugada, cobijar y plantar cara
          const found = brood.runaway
          if (found && found.away >= CATCH_AFTER && Math.hypot(found.x - pose.x, found.y - pose.y) < CATCH_REACH) {
            brood.bringBack(family.nest ?? found)
            callbacksRef.current.onHeart?.(found.x, found.y - 16)
          }
          visitFox(dt, family.mode === 'home' ? (family.nest ?? null) : null)
          controller.care(
            care.update(dt, {
              mom: pose,
              mode: family.mode,
              chicks,
              pointer: controller.threat,
              storkAloft: !storkNest.atHome,
              runaway: brood.runaway,
              fox: fox?.threat,
              raining: sceneSky.raining,
            })
          )

          // La madre va al final: es lo que se queda en el lienzo visible
          rig.root.visible = true
          baby.visible = false
          renderModel(rig, pose)
          moveTo(sprite, pose)
        }

        renderOnceRef.current = () => {
          if (!disposed) renderPose(0.016)
        }

        const draw = (now: number) => {
          if (disposed) return
          // Con tope: al volver de la ficha de un proyecto, siguen donde estaban
          const dt = Math.min(0.1, (now - lastTime) / 1000)
          lastTime = now

          envTick += dt
          if (envTick >= 1.5) {
            envTick = 0
            syncEnvironment()
          }

          renderPose(reducedMotion ? 0 : dt)

          if (!reducedMotion && !document.hidden) {
            rafId = sceneFrame(draw)
          } else {
            rafId = 0
          }
        }

        const startLoop = () => {
          if (!disposed && !reducedMotion && !document.hidden && rafId === 0) {
            lastTime = performance.now()
            rafId = sceneFrame(draw)
          }
        }

        const onVisibilityChange = () => {
          if (document.hidden) {
            if (rafId) {
              cancelSceneFrame(rafId)
              rafId = 0
            }
          } else {
            startLoop()
          }
        }

        document.addEventListener('visibilitychange', onVisibilityChange)

        syncEnvironment()
        draw(lastTime)
        setReady(true)

        cleanupThree = () => {
          renderOnceRef.current = null
          document.removeEventListener('visibilitychange', onVisibilityChange)
          rig.dispose()
          babyRig.dispose()
          renderer.dispose()
        }
      })
      .catch(() => {
        // Si WebGL o la carga diferida fallan, el estanque sigue funcionando intacto
      })
      .finally(() => {
        if (!disposed) sceneReady('ducks')
      })
    })

    return () => {
      disposed = true
      cancelUncover()
      if (rafId) cancelSceneFrame(rafId)
      if (dragRef.current) {
        if (dragRef.current.holdTimer !== null) {
          window.clearTimeout(dragRef.current.holdTimer)
        }
        dragRef.current.detachWindow()
        dragRef.current = null
      }
      window.removeEventListener('resize', syncEnvironment)
      window.removeEventListener('scroll', sendPointer)
      window.removeEventListener('pointermove', onWindowPointerMove)
      document.documentElement.removeEventListener('pointerleave', onWindowPointerLeave)
      cleanupThree?.()
      controller.releaseTurn()
      removeFox?.()
    }
  }, [brood, care, controller, foxSchedule, hydrated, reducedMotion, wide])

  const clearDragTimer = () => {
    if (dragRef.current?.holdTimer !== null && dragRef.current?.holdTimer !== undefined) {
      window.clearTimeout(dragRef.current.holdTimer)
      dragRef.current.holdTimer = null
    }
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()

    if (dragRef.current) {
      clearDragTimer()
      dragRef.current.detachWindow()
      dragRef.current = null
    }

    const targetEl = event.currentTarget
    try {
      targetEl.setPointerCapture(event.pointerId)
    } catch {
      // Eventos sintéticos en tests pueden no tener un pointerId capturable
    }

    const onDragMove = (moveEvent: PointerEvent) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== moveEvent.pointerId) return
      drag.lastX = moveEvent.clientX
      drag.lastY = moveEvent.clientY

      if (!drag.active) {
        if (Math.hypot(moveEvent.clientX - drag.startX, moveEvent.clientY - drag.startY) >= DRAG_THRESHOLD_PX) {
          clearDragTimer()
          drag.active = true
          setGrabbing(true)
          controller.startGrab(moveEvent.clientX, toPage(moveEvent.clientY))
          if (reducedMotion) renderOnceRef.current?.()
        }
        return
      }

      controller.moveGrab(moveEvent.clientX, toPage(moveEvent.clientY))
      if (reducedMotion) renderOnceRef.current?.()
    }

    const finishDrag = (endEvent: PointerEvent, cancelled: boolean) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== endEvent.pointerId) return
      clearDragTimer()
      drag.detachWindow()
      dragRef.current = null

      try {
        if (targetEl.hasPointerCapture(endEvent.pointerId)) {
          targetEl.releasePointerCapture(endEvent.pointerId)
        }
      } catch {
        // noop
      }

      if (drag.active) {
        setGrabbing(false)
        controller.endGrab()
        if (reducedMotion) renderOnceRef.current?.()
      } else if (!cancelled) {
        controller.triggerQuack()
        if (reducedMotion) renderOnceRef.current?.()
      }
    }

    const onDragUp = (upEvent: PointerEvent) => finishDrag(upEvent, false)
    const onDragCancel = (cancelEvent: PointerEvent) => finishDrag(cancelEvent, true)

    window.addEventListener('pointermove', onDragMove)
    window.addEventListener('pointerup', onDragUp)
    window.addEventListener('pointercancel', onDragCancel)

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      active: false,
      detachWindow: () => {
        window.removeEventListener('pointermove', onDragMove)
        window.removeEventListener('pointerup', onDragUp)
        window.removeEventListener('pointercancel', onDragCancel)
      },
      holdTimer: window.setTimeout(() => {
        if (!dragRef.current || dragRef.current.active) return
        dragRef.current.active = true
        dragRef.current.holdTimer = null
        setGrabbing(true)
        controller.startGrab(dragRef.current.lastX, toPage(dragRef.current.lastY))
        if (reducedMotion) renderOnceRef.current?.()
      }, HOLD_TO_GRAB_MS),
    }
  }

  if (!hydrated) return null

  return createPortal(
    <>
    {DUCKLING_SLOTS.map((i) => (
      <canvas
        key={i}
        ref={(element) => {
          ducklingRefs.current[i] = element
        }}
        data-testid="hero-duckling"
        width={SPRITE_PIXELS}
        height={SPRITE_PIXELS}
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-0 z-[39] hidden select-none will-change-transform transition-opacity duration-300 xl:block ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          width: `${SPRITE_CSS_SIZE}px`,
          height: `${SPRITE_CSS_SIZE}px`,
          transform: 'translate3d(-200px, -200px, 0)',
          imageRendering: 'pixelated',
        }}
      />
    ))}
    <div
      ref={spriteRef}
      data-testid="hero-duck-sprite"
      className="pointer-events-none absolute left-0 top-0 z-40 hidden select-none will-change-transform xl:block"
      style={{
        width: `${SPRITE_CSS_SIZE}px`,
        height: `${SPRITE_CSS_SIZE}px`,
        transform: 'translate3d(-200px, -200px, 0)',
      }}
    >
      <canvas
        ref={canvasRef}
        data-testid="hero-duck"
        width={SPRITE_PIXELS}
        height={SPRITE_PIXELS}
        aria-hidden="true"
        className={`pointer-events-none block h-full w-full transition-opacity duration-300 ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
        style={{ imageRendering: 'pixelated' }}
      />

      {/* Asa interactiva centrada sobre el pato: permite hacer clic («cuac») o arrastrarlo por toda la pantalla */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Pato blanco — haz clic para que haga cuac o arrástralo por la pantalla"
        data-testid="hero-duck-handle"
        data-cursor="pointer"
        data-grabbing={grabbing ? 'true' : 'false'}
        className={`pointer-events-auto absolute left-1/2 top-1/2 h-[68px] w-[68px] -translate-x-1/2 -translate-y-1/2 touch-none rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
          grabbing ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        onPointerDown={handlePointerDown}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            controller.triggerQuack()
          }
        }}
      />
    </div>
    </>,
    document.body
  )
})

export default HeroDuckLayer
