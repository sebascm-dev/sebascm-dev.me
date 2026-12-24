'use client'

/* eslint-disable @next/next/no-img-element */
// The 3D pieces of the Shapes scene: on the canvas and in its window.
// html-to-image needs the plain <img> it serialises, not Next's optimiser.

import { useDeferredValue } from 'react'
import { IconChevronLeft, IconChevronRight, IconDice5 } from '@tabler/icons-react'
import { SHAPE_COMPOSITIONS, SHAPE_SETS, findShapeSet, placeDevices, placeShapes, shapeBlur, shapePicture, shapeReach, shapeSpread, shuffleShapes, swapShape, type MockupState } from '@/lib/mockup'
import { Preview, previewHeight } from './Preview'
import { Divider, Slider, Tile, WideButton, cx } from './ui'
import { useStudio } from './useStudio'

/** The pieces on one side of the mockup, `front` being the camera's. */
export function ShapesLayer({ state, width, spread, side, mini = false }: { state: MockupState; width: number; spread: number; side: 'back' | 'front'; mini?: boolean }) {
  const reach = shapeReach(width, (width * state.height) / state.width)
  return (
    <div className="absolute inset-0 pointer-events-none">
      {placeShapes(state, spread)
        .filter(({ depth }) => depth > 0 === (side === 'front'))
        .map(({ slot, piece, x, y, size, rotate, depth }) => {
          const blur = shapeBlur(depth) * reach
          const filters = [
            state.shapesHue && `hue-rotate(${state.shapesHue}deg)`,
            blur && `blur(${blur}px)`,
            // What is in front of the mockup casts its shadow on it.
            depth > 0 && `drop-shadow(0 ${0.012 * reach}px ${0.02 * reach}px rgba(0, 0, 0, 0.32))`,
          ]
          return (
            <img
              key={slot}
              src={shapePicture(findShapeSet(state.shapesSet).id, piece.id, mini)}
              alt=""
              draggable={false}
              className="absolute max-w-none aspect-square"
              style={{ left: `${x}%`, top: `${y}%`, width: (size / 100) * reach, transform: `translate(-50%, -50%) rotate(${rotate}deg)`, filter: filters.filter(Boolean).join(' ') || undefined }}
            />
          )
        })}
    </div>
  )
}

const SCENE_ONLY: Partial<MockupState> = { hideText: true, watermarkEnabled: false, vfx: 'none', portraitMode: 'none' }

/** The scene in small. Each piece is a button that puts another one in its place. */
function Composer({ width }: { width: number }) {
  const { slide, state, update } = useStudio()
  const shown = useDeferredValue(slide)
  const height = previewHeight(state, width)
  // The miniature fits inside: a tall one leaves room at its sides.
  const canvasWidth = Math.min(width, (height * state.width) / state.height)
  const reach = shapeReach(canvasWidth, (canvasWidth * state.height) / state.width)
  const scene = { ...state, ...SCENE_ONLY }
  const spread = shapeSpread(scene, (placeDevices(scene, slide.media.map((m) => m.aspect)).width * state.zoom) / 100)
  return (
    <div className="grid place-items-center rounded-[12px] bg-[var(--control)]" style={{ width, height }}>
      <div role="group" aria-label="Formas de la composición" className="relative overflow-hidden rounded-[10px]" style={{ width: canvasWidth, aspectRatio: `${state.width} / ${state.height}` }}>
        <Preview slide={shown} patch={SCENE_ONLY} width={canvasWidth} height={(canvasWidth * state.height) / state.width} />
        {placeShapes(state, spread).map(({ slot, piece, x, y, size }) => (
          <button
            key={slot}
            type="button"
            title={`${piece.label}: cambiar por otra`}
            aria-label={`${piece.label}: cambiar por otra`}
            onClick={() => update(swapShape(state, slot))}
            className="absolute aspect-square rounded-full -translate-x-1/2 -translate-y-1/2 transition-[background-color,box-shadow] hover:bg-white/15 hover:shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.75)] active:bg-white/30"
            style={{ left: `${x}%`, top: `${y}%`, width: (size / 100) * reach }}
          />
        ))}
      </div>
    </div>
  )
}

export function ShapeOptions({ width }: { width: number }) {
  const { state, update } = useStudio()
  const count = SHAPE_COMPOSITIONS.length
  const current = ((state.shapesComposition % count) + count) % count
  const show = (index: number) => update({ shapesComposition: (index + count) % count, shapesPieces: [] })
  const arrow = 'grid place-items-center w-7 h-7 rounded-full bg-[#222] transition-colors hover:bg-[#2c2c2c] active:scale-95'
  return (
    <>
      <div role="group" aria-label="Juegos de formas" className="grid grid-cols-4 gap-2">
        {SHAPE_SETS.map(({ id, label, pieces }) => (
          <Tile key={id} title={label} active={state.shapesSet === id} onClick={() => update({ shapesSet: id, shapesHue: 0 })} height={42}>
            <img src={shapePicture(id, pieces[0].id, true)} alt="" draggable={false} className="absolute inset-0 m-auto h-[36px]" />
          </Tile>
        ))}
      </div>
      <Divider />
      <p className="text-center text-[11px] leading-4 text-[var(--ink-3)]">Toca una forma para cambiarla</p>
      <Composer width={width} />
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Composición anterior" title="Composición anterior" onClick={() => show(current - 1)} className={arrow}>
          <IconChevronLeft size={15} />
        </button>
        <div role="group" aria-label="Composiciones" className="flex">
          {SHAPE_COMPOSITIONS.map((_, i) => (
            <button key={i} type="button" aria-label={`Composición ${i + 1}`} title={`Composición ${i + 1}`} aria-pressed={i === current} onClick={() => show(i)} className="group p-1.5">
              <span className={cx('block w-1.5 h-1.5 rounded-full transition-colors', i === current ? 'bg-[var(--ink)]' : 'bg-[#4a4a4a] group-hover:bg-[#808080]')} />
            </button>
          ))}
        </div>
        <button type="button" aria-label="Composición siguiente" title="Composición siguiente" onClick={() => show(current + 1)} className={arrow}>
          <IconChevronRight size={15} />
        </button>
      </div>
      <WideButton onClick={() => update(shuffleShapes(state))}>
        <IconDice5 size={15} />
        Al azar
      </WideButton>
      <Slider label="Tono" min={-180} max={180} value={state.shapesHue} reset={0} format={(v) => `${v}°`} disabled={state.shapesSet === 'chrome'} onChange={(shapesHue) => update({ shapesHue })} />
    </>
  )
}
