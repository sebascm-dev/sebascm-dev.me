'use client'

// What the canvas shows of the mockup, and the angle it is seen from: the two
// pads over the compositions.

import { useDeferredValue, useLayoutEffect, useRef, useState } from 'react'
import { IconWand } from '@tabler/icons-react'
import { finderFrame, finderPatch, isMoved, offsetForFrame, padFromTilt, tiltFromPad, type Anchors, type MockupState, type Slide } from '@/lib/mockup'
import { useColumns } from './columns'
import { anchorOf } from './MockupCanvas'
import { Preview } from './Preview'
import { Pad, cx } from './ui'
import { useStudio } from './useStudio'

/** The pad takes the shape of the canvas; next to a tall one, it leaves room at the sides. */
function useSizes({ width, height }: Pick<MockupState, 'width' | 'height'>) {
  const { inside: side } = useColumns()
  const scale = Math.min(side / width, side / height)
  const picture = { width: Math.round(width * scale), height: Math.max(48, Math.round(height * scale)) }
  return { picture, pad: { width: side, height: picture.height } }
}

const sameValues = <T extends object>(a: T, b: T) => (Object.keys(b) as (keyof T)[]).every((key) => Object.is(a[key], b[key]))

/** The mockup whole and without the text. The same slide while it is only moved, so that it is not drawn again. */
function usePicture(): Slide {
  const { slide } = useStudio()
  const shown = useDeferredValue(slide)
  const next = { ...shown, state: { ...shown.state, ...finderPatch(shown.state) } }
  const [kept, keep] = useState(next)
  if (sameValues({ ...kept, state: 0 }, { ...next, state: 0 }) && sameValues(kept.state, next.state)) return kept
  keep(next)
  return next
}

/** A frame around the part of the mockup that the canvas shows; dragging it chooses another one. */
export function Viewfinder() {
  const { state, update, tidy, canvasRef } = useStudio()
  const { picture, pad } = useSizes(state)
  const shown = usePicture()
  const pictureRef = useRef<HTMLDivElement>(null)

  // Only the page knows how far from the middle the text sends the mockup.
  const [anchors, setAnchors] = useState<Anchors>({ canvas: { x: 0, y: 0 }, picture: { x: 0, y: 0 } })
  useLayoutEffect(() => {
    const next = { canvas: anchorOf(canvasRef.current), picture: anchorOf(pictureRef.current) }
    setAnchors((now) => (sameValues(now.canvas, next.canvas) && sameValues(now.picture, next.picture) ? now : next))
  }, [state, shown, canvasRef])

  const frame = finderFrame(state, anchors)
  const box = { width: picture.width * frame.size, height: picture.height * frame.size, borderRadius: Math.min(14, picture.height * frame.size * 0.3) }
  const inset = (pad.width - picture.width) / 2
  return (
    <Pad
      label="Parte del mockup que se ve"
      hint="Arrastra el marco para elegir"
      x={0.5 + (frame.x * picture.width) / pad.width}
      y={0.5 + frame.y}
      onMove={(x, y) => update(offsetForFrame({ x: ((x - 0.5) * pad.width) / picture.width, y: y - 0.5 }, state.zoom, anchors))}
      onReset={tidy}
      resetIcon={<IconWand size={14} />}
      resetLabel="Ordenar"
      moved={isMoved(state)}
      className="grid place-items-center rounded-[14px]"
      style={{ height: pad.height }}
    >
      <span className={cx('relative overflow-clip', inset > 0 && 'rounded-[10px]')} style={picture}>
        <Preview slide={shown} canvasRef={pictureRef} {...picture} />
        <span aria-hidden className="absolute -translate-1/2 shadow-[0_0_0_999px_rgba(0,0,0,0.5)]" style={{ ...box, left: `${50 + frame.x * 100}%`, top: `${50 + frame.y * 100}%` }} />
        {/* Where the frame would go. */}
        <span
          aria-hidden
          className="absolute -translate-1/2 grid place-items-center border border-white/80 opacity-0 transition-opacity group-hover/pad:opacity-100 group-active/pad:opacity-0"
          style={{ ...box, left: `calc(var(--pointer-x, 50%) - ${inset}px)`, top: 'var(--pointer-y, 50%)' }}
        >
          <span className="size-1 rounded-full bg-white" />
        </span>
      </span>
    </Pad>
  )
}

/** Turns the mockup around the point the handle is taken to. */
export function TiltPad() {
  const { state, update } = useStudio()
  const { picture, pad } = useSizes(state)
  const shown = usePicture()
  const { rotateX, rotateY, rotateZ } = state.home
  const handle = padFromTilt(state.rotateX, state.rotateY)
  return (
    <Pad
      label="Inclinación del mockup"
      hint="Arrastra el mando o haz clic"
      x={handle.x}
      y={handle.y}
      onMove={(x, y) => update(tiltFromPad(x, y))}
      onReset={() => update({ rotateX, rotateY, rotateZ })}
      resetIcon={<IconWand size={14} />}
      resetLabel="Volver al ángulo de la composición"
      moved={state.rotateX !== rotateX || state.rotateY !== rotateY || state.rotateZ !== rotateZ}
      className="grid place-items-center rounded-[14px]"
      style={{ height: pad.height }}
    >
      <Preview slide={shown} {...picture} />
    </Pad>
  )
}
