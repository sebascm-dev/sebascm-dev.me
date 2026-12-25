'use client'

// What goes over the scene: the shadow that falls on it, and the effect.

import { useEffect, useMemo, useReducer } from 'react'
import { VFX_PROGRAMS, shadowLayer, shadowPicture, shadowStroke, vfxLayer, type MockupState, type Slide, type VfxProgram } from '@/lib/mockup'
import { LivePicture } from './LivePicture'
import { hasPicture, loadPicture, type Brush } from './painter'

/** Longest side of an effect, in pixels: more would only be seen in the size of the file. */
const EFFECT_SIDE = 1920
/** Pixels of the pictures of the shadows, across. */
const SHADOW_WIDTH = 1600

const BRUSHES = Object.fromEntries(Object.keys(VFX_PROGRAMS).map((program) => [program, { program }])) as Record<VfxProgram, Brush>

type Layer = {
  state: MockupState
  /** Pixels the canvas is drawn with, across. */
  pixels: number
  /** Seconds since the slide came, or null on one that does not move. */
  time: number | null
}

/** @param unit On-screen px of one px of the canvas. */
export function EffectLayer({ state, pixels, time, unit }: Layer & { unit: number }) {
  const layer = vfxLayer(state.vfx, state.vfxIntensity)
  if (!layer) return null
  const style = { opacity: layer.opacity, mixBlendMode: layer.blend }
  if ('tile' in layer) return <div className="absolute inset-0 pointer-events-none" style={{ ...style, backgroundImage: layer.tile, backgroundSize: `${layer.size * unit}px` }} />
  const most = EFFECT_SIDE * Math.min(1, state.width / state.height)
  return <LivePicture brush={BRUSHES[layer.program]} size={state} pixels={Math.min(pixels, most)} time={time ?? layer.still} style={style} />
}

/** Whether there is a picture to draw with; it is sent for if there is not. */
function usePicture(address: string | null): boolean {
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const ready = address !== null && hasPicture(address)
  useEffect(() => {
    if (address === null || ready) return
    let on = true
    loadPicture(address).then(
      () => on && refresh(),
      () => {
        // It stays still.
      },
    )
    return () => {
      on = false
    }
  }, [address, ready])
  return ready
}

/** @param mini There is no use in more than its miniature. */
export function ShadowLayer({ state, pixels, time, mini }: Layer & { mini: boolean }) {
  const { sceneShadowId: id, sceneBlend: blend, sceneOpacity } = state
  const brush = useMemo(() => shadowStroke(id, blend), [id, blend])
  const ready = usePicture(time === null ? null : brush.picture)
  const { opacity, ...still } = shadowLayer(id, blend, sceneOpacity, mini)
  if (time === null || !ready) return <div className="absolute inset-0 pointer-events-none" style={{ ...still, opacity }} />
  return <LivePicture brush={brush} size={state} pixels={Math.min(pixels, SHADOW_WIDTH)} time={time} style={{ opacity }} />
}

/** Has at hand what a slide draws with when it moves, so that it does from its first moment. */
export async function readyToMove({ state }: Slide): Promise<void> {
  if (state.sceneId === 'shadow') await loadPicture(shadowPicture(state.sceneShadowId))
}
