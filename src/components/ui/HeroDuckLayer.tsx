'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { DuckController, createEllipticalNavGrid, type WaterNavGrid } from './duck-ai'
import { applyDuckPose, createVoxelDuck } from './duck-model'
import { playDuckQuack } from './duck-sound'
import { POND_PIXEL_GRID } from './pond-shader'

const WORLD_W = 10
const WORLD_H = 8
/** Vista cenital (74°): coincide con el ángulo superior del estanque dejando ver pico, ojos y cola */
const CAMERA_ELEVATION_RAD = (74 * Math.PI) / 180
const CAMERA_DISTANCE = 14

export interface HeroDuckHandle {
  setNavGrid: (nav: WaterNavGrid) => void
  setPointer: (u: number | null, v: number | null) => void
  isHit: (u: number, v: number) => boolean
  handleClick: (u: number, v: number) => 'quack' | 'curious' | 'ignored'
}

interface HeroDuckLayerProps {
  onRipple: (u: number, v: number, strength: number) => void
}

/**
 * Capa 3D en Three.js renderizada a resolución pixel-art (215×172, `nearest`)
 * con cámara ortográfica cenital bloqueada 1:1 a las coordenadas UV del estanque.
 */
const HeroDuckLayer = forwardRef<HeroDuckHandle, HeroDuckLayerProps>(function HeroDuckLayer(
  { onRipple },
  ref
) {
  const reducedMotion = useReducedMotion()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)

  const onRippleRef = useRef(onRipple)
  useEffect(() => {
    onRippleRef.current = onRipple
  }, [onRipple])

  const [controller] = useState(
    () =>
      new DuckController({
        nav: createEllipticalNavGrid(),
        onRipple: (u, v, strength) => onRippleRef.current(u, v, strength),
        onQuack: () => playDuckQuack(),
      })
  )

  useImperativeHandle(
    ref,
    () => ({
      setNavGrid: (nav) => controller.setNavGrid(nav),
      setPointer: (u, v) => controller.setPointer(u, v),
      isHit: (u, v) => controller.isHit(u, v),
      handleClick: (u, v) => controller.handleClick(u, v),
    }),
    [controller]
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let disposed = false
    let rafId = 0
    let visible = true
    let cleanupThree: (() => void) | null = null

    import('three')
      .then((THREE) => {
        if (disposed) return

        let renderer: import('three').WebGLRenderer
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
        renderer.setSize(POND_PIXEL_GRID[0], POND_PIXEL_GRID[1], false)
        renderer.localClippingEnabled = true
        renderer.setClearColor(0x000000, 0)

        const scene = new THREE.Scene()

        // Proyección ortográfica cenital exacta: (x, 0, z) en [-5..5]×[-4..4] cae al subpíxel en UV [0..1]
        const sinElev = Math.sin(CAMERA_ELEVATION_RAD)
        const cosElev = Math.cos(CAMERA_ELEVATION_RAD)
        const camera = new THREE.OrthographicCamera(
          -WORLD_W / 2,
          WORLD_W / 2,
          (WORLD_H / 2) * sinElev,
          -(WORLD_H / 2) * sinElev,
          0.1,
          40
        )
        camera.position.set(0, CAMERA_DISTANCE * sinElev, CAMERA_DISTANCE * cosElev)
        camera.lookAt(0, 0, 0)

        // Iluminación: luz superior cálida + rebote cian suave del estanque
        const hemi = new THREE.HemisphereLight(0xfff7e6, 0x0e4459, 1.35)
        scene.add(hemi)

        const keyLight = new THREE.DirectionalLight(0xfff4d6, 1.25)
        keyLight.position.set(-4, 12, 5)
        scene.add(keyLight)

        const rimLight = new THREE.DirectionalLight(0x67e8f9, 0.55)
        rimLight.position.set(6, 5, -6)
        scene.add(rimLight)

        // Plano horizontal del agua (y >= 0 visible): al zambullirse el pato se sumerge de verdad
        const waterClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
        const rig = createVoxelDuck(THREE, waterClipPlane)
        scene.add(rig.root)

        let lastTime = performance.now()

        const draw = (now: number) => {
          if (disposed) return
          const dt = (now - lastTime) / 1000
          lastTime = now
          const pose = controller.update(reducedMotion ? 0 : dt)
          applyDuckPose(rig, pose, WORLD_W, WORLD_H)
          renderer.render(scene, camera)

          if (!reducedMotion && visible && !document.hidden) {
            rafId = window.requestAnimationFrame(draw)
          } else {
            rafId = 0
          }
        }

        const startLoop = () => {
          if (!disposed && !reducedMotion && visible && !document.hidden && rafId === 0) {
            lastTime = performance.now()
            rafId = window.requestAnimationFrame(draw)
          }
        }

        const onVisibilityChange = () => {
          if (document.hidden) {
            if (rafId) {
              window.cancelAnimationFrame(rafId)
              rafId = 0
            }
          } else {
            startLoop()
          }
        }

        const observer =
          typeof IntersectionObserver !== 'undefined'
            ? new IntersectionObserver(
                (entries) => {
                  visible = entries[0]?.isIntersecting ?? true
                  if (visible) startLoop()
                  else if (rafId) {
                    window.cancelAnimationFrame(rafId)
                    rafId = 0
                  }
                },
                { threshold: 0.01 }
              )
            : null
        observer?.observe(canvas)
        document.addEventListener('visibilitychange', onVisibilityChange)

        // Primer frame inmediato (con reducedMotion queda un único frame estático sin bucle)
        draw(lastTime)
        setReady(true)

        cleanupThree = () => {
          observer?.disconnect()
          document.removeEventListener('visibilitychange', onVisibilityChange)
          rig.dispose()
          renderer.dispose()
        }
      })
      .catch(() => {
        // Si WebGL o la carga diferida fallan, el estanque sigue funcionando intacto
      })

    return () => {
      disposed = true
      if (rafId) window.cancelAnimationFrame(rafId)
      cleanupThree?.()
    }
  }, [controller, reducedMotion])

  return (
    <canvas
      ref={canvasRef}
      data-testid="hero-duck"
      width={POND_PIXEL_GRID[0]}
      height={POND_PIXEL_GRID[1]}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-300 ${
        ready ? 'opacity-100' : 'opacity-0'
      }`}
      style={{ imageRendering: 'pixelated' }}
    />
  )
})

export default HeroDuckLayer
