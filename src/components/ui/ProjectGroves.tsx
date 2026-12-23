'use client'

// Las pozas de proyecto del recorrido móvil. El claro de hierba va debajo del río; la orilla de la
// charca, encima de la captura, dentro del hueco que deja cada tablón en HeroJourney.

import { useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { composeGrove, paintGrove, type Grove, type GrovePlant, type GroveSpot, type PixelLayer } from './grove'
import { useLiveGrass } from './HeroGrass'
import { plantMeadow } from './meadow-grass'
import { RIVER_PIXEL } from './river-geometry'

const GROW_MS = 1100
const SHEETS: Record<GrovePlant['kind'], { src: string; frame: number; frames: number }> = {
  rock: { src: '/images/scene/river-rocks.webp', frame: 24, frames: 6 },
  cattails: { src: '/images/scene/reeds-bank.webp', frame: 32, frames: 4 },
  flowers: { src: '/images/scene/flowers-bank.webp', frame: 24, frames: 4 },
}

const canvasStyle = (layer: PixelLayer, origin = { left: 0, top: 0 }) => ({
  imageRendering: 'pixelated' as const,
  width: layer.cols * RIVER_PIXEL,
  height: layer.rows * RIVER_PIXEL,
  left: layer.left * RIVER_PIXEL - origin.left,
  top: layer.top * RIVER_PIXEL - origin.top,
})

function Ground({ ground, grown, still, filter }: { ground: Grove['ground']; grown: boolean; still: boolean; filter?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const progressRef = useRef(0)
  const live = useLiveGrass()

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const image = ctx.createImageData(ground.cols, ground.rows)
    const draw = (progress: number) => {
      composeGrove(ground, progress, image.data)
      ctx.putImageData(image, 0, 0)
    }
    if (!grown) return
    if (still || progressRef.current >= 1) {
      progressRef.current = 1
      draw(1)
      return live ? plantMeadow(image, ground).remove : undefined
    }
    let mow: (() => void) | undefined
    let rafId = 0
    let last = performance.now()
    const frame = (now: number) => {
      progressRef.current = Math.min(1, progressRef.current + Math.max(0, now - last) / GROW_MS)
      last = now
      draw(progressRef.current)
      if (progressRef.current < 1) rafId = window.requestAnimationFrame(frame)
      else if (live) mow = plantMeadow(image, ground).remove
    }
    rafId = window.requestAnimationFrame(frame)
    return () => {
      window.cancelAnimationFrame(rafId)
      mow?.()
    }
  }, [ground, grown, still, live])

  return <canvas ref={ref} data-testid="journey-grove" width={ground.cols} height={ground.rows} className="absolute" style={{ ...canvasStyle(ground), filter }} />
}

function Rim({ rim, plants, pool, filter }: { rim: PixelLayer; plants: GrovePlant[]; pool: { left: number; top: number }; filter?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    let alive = true
    const image = ctx.createImageData(rim.cols, rim.rows)
    image.data.set(rim.pixels)
    ctx.putImageData(image, 0, 0)
    const load = (kind: GrovePlant['kind']) =>
      new Promise<[string, HTMLImageElement | null]>((resolve) => {
        const sheet = new Image()
        sheet.onload = () => resolve([kind, sheet])
        sheet.onerror = () => resolve([kind, null])
        sheet.src = SHEETS[kind].src
      })
    void Promise.all((Object.keys(SHEETS) as GrovePlant['kind'][]).map(load)).then((loaded) => {
      if (!alive) return
      const sheets = Object.fromEntries(loaded)
      ctx.imageSmoothingEnabled = false
      ctx.shadowColor = 'rgba(0,0,0,0.55)'
      ctx.shadowOffsetY = 1.5
      ctx.shadowBlur = 2
      for (const plant of plants) {
        const sheet = sheets[plant.kind]
        if (!sheet) continue
        const { frame, frames } = SHEETS[plant.kind]
        const size = Math.round(plant.size / RIVER_PIXEL)
        ctx.save()
        ctx.translate(Math.round(plant.x / RIVER_PIXEL - rim.left), Math.round(plant.y / RIVER_PIXEL - rim.top))
        ctx.rotate(plant.rotation)
        ctx.drawImage(sheet, (plant.variant % frames) * frame, 0, frame, frame, -size / 2, -size / 2, size, size)
        ctx.restore()
      }
    })
    return () => {
      alive = false
    }
  }, [rim, plants])

  return <canvas ref={ref} width={rim.cols} height={rim.rows} className="absolute max-w-none" style={{ ...canvasStyle(rim, pool), filter }} />
}

export default function ProjectGroves({ spots, slots, axisX, arrived, still, filter }: {
  spots: GroveSpot[]
  /** Hueco de cada captura en el contenido, donde se monta su orilla */
  slots: (HTMLElement | null)[]
  axisX: (y: number) => number
  /** Cuántas paradas ha alcanzado ya el agua */
  arrived: number
  still: boolean
  filter?: string
}) {
  const groves = useMemo(() => spots.map((spot, i) => paintGrove(spot, axisX, i * 7 + 1)), [spots, axisX])
  return groves.map(({ ground, rim, plants }, i) => {
    const { pool } = spots[i]
    const slot = slots[i]
    return (
      <span key={i}>
        <Ground ground={ground} grown={i < arrived} still={still} filter={filter} />
        {rim && pool && slot && createPortal(<Rim rim={rim} plants={plants} pool={pool} filter={filter} />, slot)}
      </span>
    )
  })
}
