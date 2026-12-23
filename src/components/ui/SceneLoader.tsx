'use client'

// Pantalla de carga de la portada: mamá pato y sus crías de paseo mientras se prepara el estanque. Viene en
// el HTML con los dibujos dentro, así que sale con el primer pintado; todo lo que se mueve son `transform`,
// que siguen fluidos aunque la página esté ocupada. Cuando la escena está entera se abre como una onda en
// el agua. Al llegar desde otra página de la web no sale. Sin JavaScript, el CSS la quita solo.

import { useEffect, useState, useSyncExternalStore } from 'react'
import { LOADER_SPRITES } from './loader-sprites'
import { coverScene, isSceneReady, onSceneReady, scenePieces } from './scene-ready'

/** Menos de esto parecería un parpadeo. Se cuenta desde que empieza a cargar la página */
const MIN_MS = 900
/** Pase lo que pase no tapa la página más de esto. Es menos que lo que espera el recambio en CSS (`scene-loader-giveup`) */
const MAX_MS = 5500
/** Lo que tarda en abrirse, con algo de margen por si no llega el aviso del final */
const LEAVE_MS = 1100
/** Píxeles de pantalla por píxel de arte: algo más grande que en la escena, que aquí es la protagonista */
const PIXEL = 3
/** Avance con el que se sirve la página, antes de que haya nada que contar */
const HEAD_START = 0.12

const BROOD = 3
const emptySubscribe = () => () => {}
const { mother, duckling, ground, prints } = LOADER_SPRITES

const tile = ({ src, width, height }: { src: string; width: number; height: number }) => ({
  width: `calc(100% + ${width * PIXEL}px)`,
  height: height * PIXEL,
  marginTop: (-height * PIXEL) / 2,
  backgroundImage: `url(${src})`,
  backgroundSize: `${width * PIXEL}px ${height * PIXEL}px`,
  ['--tile' as string]: `${-width * PIXEL}px`,
})

function Walker({ sprite, delay = 0 }: { sprite: typeof mother | typeof duckling; delay?: number }) {
  const size = { width: sprite.width * PIXEL, height: sprite.height * PIXEL }
  return (
    <span className="relative block shrink-0 overflow-hidden" style={size}>
      {/* La tira entera se corre fotograma a fotograma */}
      <span
        className="scene-loader-step absolute left-0 top-0 block"
        style={{ width: size.width * 4, height: size.height, backgroundImage: `url(${sprite.src})`, backgroundSize: '100% 100%', animationDelay: `${delay}ms` }}
      />
    </span>
  )
}

/** Espera a que las imágenes que ya están pedidas se puedan pintar; las de más abajo no cuentan */
const imagesDecoded = () =>
  Promise.all([...document.images].filter((image) => image.loading !== 'lazy').map((image) => image.decode().catch(() => {})))

export default function SceneLoader({ hasActivity }: { hasActivity: boolean }) {
  // Solo tapa la carga inicial: en una navegación interna no está en el HTML y ya no hace falta
  const [phase, setPhase] = useState<'up' | 'leaving' | 'gone'>(() =>
    typeof document === 'undefined' || document.querySelector('[data-scene-loader]') ? 'up' : 'gone'
  )
  const [progress, setProgress] = useState(HEAD_START)
  /** Ya hay JavaScript a cargo: sobra el recambio en CSS */
  const live = useSyncExternalStore(emptySubscribe, () => true, () => false)

  useEffect(() => {
    if (phase !== 'up') return
    coverScene(true)
    const pieces = scenePieces(window.innerWidth, hasActivity)
    const isWhole = () => pieces.every(isSceneReady)
    let left = false
    let settling = false
    const leave = () => {
      if (left) return
      left = true
      coverScene(false)
      setPhase('leaving')
    }
    const check = async () => {
      // Una pieza que se repinta no hace retroceder la barra
      const done = pieces.filter(isSceneReady).length / pieces.length
      setProgress((current) => Math.max(current, HEAD_START + done * (1 - HEAD_START)))
      if (settling || !isWhole()) return
      settling = true
      await Promise.all([imagesDecoded(), new Promise((resolve) => setTimeout(resolve, MIN_MS - performance.now()))])
      settling = false
      // Mientras tanto puede haber cambiado de tamaño la ventana y estar repintándose algo
      if (isWhole()) leave()
    }
    const unsubscribe = onSceneReady(check)
    void check()

    // En una pestaña de fondo no se pinta nada: la espera empieza a contar cuando se mira
    let giveUp = 0
    const countDown = (ms: number) => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', onVisible)
      giveUp = window.setTimeout(leave, Math.max(0, ms))
    }
    const onVisible = () => countDown(MAX_MS)
    document.addEventListener('visibilitychange', onVisible)
    countDown(MAX_MS - performance.now())
    return () => {
      left = true
      coverScene(false)
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
      window.clearTimeout(giveUp)
    }
  }, [phase, hasActivity])

  useEffect(() => {
    if (phase !== 'leaving') return
    const timer = window.setTimeout(() => setPhase('gone'), LEAVE_MS)
    return () => window.clearTimeout(timer)
  }, [phase])

  if (phase === 'gone') return null
  return (
    <div
      data-scene-loader
      data-state={phase}
      data-live={live || undefined}
      aria-hidden="true"
      className="scene-loader fixed inset-0 z-[90] flex select-none flex-col items-center justify-center overflow-hidden"
      onAnimationEnd={(event) => {
        if (phase === 'leaving' && event.target === event.currentTarget) setPhase('gone')
      }}
    >
      <div className="scene-loader-stage flex w-full flex-col items-center">
        <div className="scene-loader-strip relative w-[min(100%,620px)]" style={{ height: ground.height * PIXEL }}>
          <div className="scene-loader-tile absolute left-0 top-1/2" style={tile(ground)} />
          <div className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `calc(50% - ${(duckling.width * PIXEL * BROOD) / 2}px)` }}>
            <div className="scene-loader-tile absolute left-0 top-1/2" style={tile(prints)} />
          </div>
          <div className="absolute inset-0 flex items-center justify-center gap-1.5">
            {Array.from({ length: BROOD }, (_, i) => (
              <Walker key={i} sprite={duckling} delay={-130 * i - 70} />
            ))}
            <Walker sprite={mother} />
          </div>
        </div>
        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.25em] text-white/70">Preparando el estanque</p>
        <span className="mt-4 block h-[3px] w-36 overflow-hidden bg-white/10">
          <span className="block h-full origin-left bg-[var(--accent)] transition-transform duration-500 ease-out" style={{ transform: `scaleX(${progress})` }} />
        </span>
      </div>
    </div>
  )
}
