'use client'

import { useEffect, useRef } from 'react'
import { createLeaf } from '@/components/ui/ambience'
import { createGrassField, type GrassField, type GrassPlot } from '@/components/ui/grass-field'
import { plantOnGreen } from '@/components/ui/grass'
import { BLADE_LOOK } from '@/components/ui/ground'
import { RIVER_PIXEL } from '@/components/ui/river-geometry'
import { noise } from '@/components/ui/terrain-brush'
import { crosswind, downwind } from '@/components/ui/wind'
import { createWindClock, windClock } from '@/components/ui/wind-clock'
import { rustlePlants } from '@/components/ui/wind-rustle'
import { drawTrail } from './ant-trail'
import styles from './project-sheet.module.css'

const PLOT_FRAME_MS = 1000 / 60 - 3

export default function PlotWind() {
  const ref = useRef<HTMLDivElement>(null)
  const turf = useRef<HTMLCanvasElement>(null)
  const ants = useRef<HTMLCanvasElement>(null)
  const leaf = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const garden = ref.current!
    const canvas = turf.current!
    const trail = ants.current!
    const ctx = trail.getContext('2d')
    const doc = garden.ownerDocument
    const win = doc.defaultView!
    const reduced = win.matchMedia('(prefers-reduced-motion: reduce)')
    const clock = doc === document ? windClock : createWindClock()
    const seen = new WeakSet()
    const blade = leaf.current!
    let field: GrassField | null = null
    let plot: GrassPlot | undefined
    let disposed = false
    let started = false
    let frame = 0
    let width = 0,
      height = 0
    let left = 0,
      top = 0,
      originDirty = true
    let last = 0,
      lastTrail = 0
    let falling: ReturnType<typeof createLeaf> | undefined
    let dropAt = performance.now() / 1000 + 1.2

    function resize() {
      originDirty = true
      width = garden.clientWidth
      height = garden.clientHeight
      if (!width || !height) return
      trail.width = Math.max(150, Math.round(trail.clientWidth / 1.8))
      if (!field) return
      const w = Math.ceil(width / RIVER_PIXEL),
        h = Math.ceil(height / RIVER_PIXEL)
      if (plot && w === canvas.width && h === canvas.height) return
      if (plot) field.remove(plot)
      canvas.width = w
      canvas.height = h
      const source = new ImageData(w, h)
      // Verde del césped en penumbra. El relieve y la luz los calcula el shader del Hero.
      new Uint32Array(source.data.buffer).fill(0xff1d2512)
      plot = {
        area: { x: 0, y: 0, width: w, height: h },
        source,
        blades: plantOnGreen(source.data, w, h, noise),
        ...BLADE_LOOK,
      }
      field.add(plot)
    }

    function tick(ms: number) {
      frame = requestAnimationFrame(tick)
      if (doc.documentElement.dataset.dive) return
      if (ctx && height > 650 && ms - lastTrail >= PLOT_FRAME_MS) {
        drawTrail(ctx, ms / 1000)
        lastTrail = ms
      }
      if (!width || !height || ms - last < PLOT_FRAME_MS) return
      if (!started) {
        started = true
        void createGrassField(canvas)
          .then((result) => {
            if (disposed) {
              result?.dispose()
              return
            }
            field = result
            resize()
          })
          .catch(() => {
            /* Sin WebGL se mantienen las hojas y la vegetación. */
          })
      }
      const now = ms / 1000
      const dt = Math.min(0.1, (ms - last) / 1000)
      last = ms
      if (originDirty) {
        const hero = doc.getElementById('hero')?.getBoundingClientRect()
        left = hero?.left ?? 0
        top = hero?.top ?? 0
        originDirty = false
      }
      const gusts = clock.advance({ left: -left, top: -top, width, height }, now, false)
      for (const gust of gusts) {
        if (seen.has(gust)) continue
        seen.add(gust)
        rustlePlants(gust, garden, { left, top })
      }
      // El reloj usa coordenadas del Hero y la hierba se pinta dentro de la ficha.
      const along = downwind(left, top)
      field?.draw({
        time: now,
        from: 0,
        to: canvas.height,
        grown: () => 1,
        light: [1, 1, 0],
        gusts: gusts.map((g) => ({
          ...g,
          from: g.from + along,
          to: g.to + along,
          lane: g.lane + crosswind(left, top),
        })),
      })
      if (!falling && now >= dropAt) {
        const tree = garden.querySelector('.' + styles.orange)!.getBoundingClientRect()
        falling = createLeaf(
          {
            x: tree.left + tree.width * 0.45,
            y: tree.bottom * 0.72,
            radius: tree.width * 0.18,
            wind: { x: width < 701 ? 10 : 48, y: 22 },
          },
          () => ({ kind: 'ground' }),
          Math.random,
        )
      }
      if (falling) {
        const sprite = falling.step(dt)
        if (sprite) {
          blade.style.backgroundPositionX = (100 * sprite.frame) / (sprite.frames - 1) + '%'
          blade.style.transform =
            'translate(' +
            Math.round(sprite.x) +
            'px,' +
            Math.round(sprite.y) +
            'px) rotate(' +
            sprite.angle +
            'deg) scale(' +
            sprite.size / 16 +
            ')'
        } else {
          falling = undefined
          dropAt = now + 2
          blade.style.transform = ''
        }
      }
    }
    function sync() {
      cancelAnimationFrame(frame)
      if (doc.hidden || document.hidden || reduced.matches) {
        if (reduced.matches) garden.getAnimations({ subtree: true }).forEach((a) => a.cancel())
        return
      }
      frame = requestAnimationFrame(tick)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(garden)
    sync()
    reduced.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      field?.dispose()
      reduced.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return (
    <div ref={ref} className={styles.garden} aria-hidden="true">
      <canvas ref={turf} className={styles.blades} />
      {['olive', 'orange', 'pine', 'flowers'].map((plant) => (
        <span key={plant} className={`scene-sway ${styles[plant]}`} />
      ))}
      <div ref={leaf} className={styles.leaf} />
      <div className={styles.bank}>
        <div className={styles.rocks} />
        {['grass', 'sprig', 'daisies', 'thicket', 'bush'].map((plant) => (
          <span key={plant} className={`scene-sway ${styles[plant]}`} />
        ))}
        <canvas ref={ants} className={styles.colony} height={56} />
      </div>
    </div>
  )
}
