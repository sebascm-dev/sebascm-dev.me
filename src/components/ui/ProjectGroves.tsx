'use client'

// Las pozas de proyecto del recorrido móvil; sus dos lienzos los usa también HeroGroves en escritorio. El claro de hierba va debajo del río; la orilla de la
// charca, encima de la captura, dentro del hueco que deja cada tablón en HeroJourney.

import { useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { paintGrove, type Grove, type GrovePlant, type GroveSpot, type PixelLayer } from './grove'
import { useLiveGrass } from './HeroGrass'
import { plantMeadow } from './meadow-grass'
import { RIVER_PIXEL } from './river-geometry'

const SHEETS: Record<GrovePlant['kind'], { src: string; frame: number; frames: number }> = {
  rock: { src: '/images/scene/river-rocks.webp', frame: 24, frames: 6 },
  cattails: { src: '/images/scene/reeds-bank.webp', frame: 32, frames: 4 },
  flowers: { src: '/images/scene/flowers-bank.webp', frame: 24, frames: 4 },
}

type RimSheets = Record<GrovePlant['kind'], HTMLImageElement | null>
let rimSheetsPromise: Promise<RimSheets> | null = null

/** Carga y cachea una única vez las hojas de sprites de las orillas de los proyectos. */
function loadRimSheets(): Promise<RimSheets> {
  return (rimSheetsPromise ??= Promise.all(
    (Object.keys(SHEETS) as GrovePlant['kind'][]).map(
      (kind) =>
        new Promise<readonly [GrovePlant['kind'], HTMLImageElement | null]>((resolve) => {
          const sheet = new Image()
          sheet.onload = () => resolve([kind, sheet] as const)
          sheet.onerror = () => resolve([kind, null] as const)
          sheet.src = SHEETS[kind].src
        })
    )
  ).then((loaded) => Object.fromEntries(loaded) as RimSheets))
}

const canvasStyle = (layer: PixelLayer, origin = { left: 0, top: 0 }) => ({
  imageRendering: 'pixelated' as const,
  width: layer.cols * RIVER_PIXEL,
  height: layer.rows * RIVER_PIXEL,
  left: layer.left * RIVER_PIXEL - origin.left,
  top: layer.top * RIVER_PIXEL - origin.top,
})

export function Ground({ ground, filter, testId = 'journey-grove', planted = true }: {
  ground: Grove['ground']
  filter?: string
  testId?: string
  /** Con briznas que mueve el viento */
  planted?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useLiveGrass()

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const image = new ImageData(ground.pixels, ground.cols, ground.rows)
    ctx.putImageData(image, 0, 0)
    return live && planted ? plantMeadow(image, ground).remove : undefined
  }, [ground, live, planted])

  return <canvas ref={ref} data-testid={testId} width={ground.cols} height={ground.rows} className="absolute max-w-none" style={{ ...canvasStyle(ground), filter }} />
}

export function Rim({ rim, plants, pool, filter, testId }: {
  rim: PixelLayer
  plants: GrovePlant[]
  pool: { left: number; top: number }
  filter?: string
  testId?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    let alive = true
    ctx.putImageData(new ImageData(rim.pixels, rim.cols, rim.rows), 0, 0)
    void loadRimSheets().then((sheets) => {
      if (!alive) return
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

  return <canvas ref={ref} data-testid={testId} width={rim.cols} height={rim.rows} className="pointer-events-none absolute max-w-none" style={{ ...canvasStyle(rim, pool), filter }} />
}

export default function ProjectGroves({ spots, slots, axisX, filter }: {
  spots: GroveSpot[]
  /** Hueco de cada captura en el contenido, donde se monta su orilla */
  slots: (HTMLElement | null)[]
  axisX: (y: number) => number
  filter?: string
}) {
  const groves = useMemo(() => spots.map((spot, i) => paintGrove(spot, axisX, i * 7 + 1)), [spots, axisX])
  return groves.map(({ ground, floor, rim, plants }, i) => {
    const { pool } = spots[i]
    const slot = slots[i]
    return (
      <span key={i}>
        <Ground ground={ground} filter={filter} />
        {floor && <Ground ground={floor} filter={filter} planted={false} />}
        {rim && pool && slot && createPortal(<Rim rim={rim} plants={plants} pool={pool} filter={filter} />, slot)}
      </span>
    )
  })
}
