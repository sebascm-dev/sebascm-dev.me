'use client'

/* eslint-disable @next/next/no-img-element */
// The 3D pieces of the Shapes scene: on the canvas and in its window.
// html-to-image needs the plain <img> it serialises, not Next's optimiser.

import { useCallback, useRef, useState, type CSSProperties } from 'react'
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { SHAPE_COMPOSITIONS, SHAPE_SETS, composeShapes, findShapeSet, placeShapes, putShape, shapeBlur, shapePicture, shapeReach, shapeView, shuffleShapes, strayOf, type MockupState, type ShapePiece, type ShapeSetId } from '@/lib/mockup'
import { IconDice } from './icons'
import { Divider, Popover, Slider, Tile, WideButton, cx } from './ui'
import { useStudio } from './useStudio'

type ShapesLayerProps = {
  state: MockupState
  width: number
  /** How far from the mockup they go; see `shapeSpread`. */
  spread: number
  side: 'back' | 'front'
  /** Whether a text takes the mockup off the middle of the canvas, and the pieces with it. */
  paired: boolean
  mini?: boolean
  /** What a transition does to them. */
  transform?: string
  /** What they do as the mockup comes and goes. */
  passing?: CSSProperties
}

/** The pieces on one side of the mockup, `front` being the camera's. */
export function ShapesLayer({ state, width, spread, side, paired, mini = false, transform, passing }: ShapesLayerProps) {
  const height = (width * state.height) / state.width
  const reach = shapeReach(width, height)
  const closer = state.zoom / state.home.zoom
  const stray = strayOf(state)

  /**
   * CSS length of a coordinate. The canvas publishes where the mockup ends up
   * next to the text; on the side it leaves smaller, the pieces keep to the
   * edge of the canvas.
   */
  const along = (axis: 'x' | 'y', at: number, length: number, spread: number, scale: number, slid: number) => {
    const from = (at - 50) / 100
    if (!paired) return length / 2 + from * spread * length * scale + slid
    const middle = `var(--scene-${axis}, ${length / 2}px)`
    const room = from > 0 ? `${length}px - ${middle}` : middle
    return `calc(${middle} + ${Math.sign(from) * scale} * min(${Math.abs(from) * spread * length}px, (${room}) * ${Math.abs(from) * 2}) + ${slid}px)`
  }

  return (
    <div className="absolute inset-0 pointer-events-none" style={{ transform }}>
      <div className="absolute inset-0" style={passing}>
        {placeShapes(state)
          .filter(({ depth }) => depth > 0 === (side === 'front'))
          .map(({ slot, piece, x, y, size, rotate, depth }) => {
            const { scale, slide, opacity } = shapeView(depth, closer)
            if (opacity === 0) return null
            const px = reach * scale
            const blur = shapeBlur(depth) * px
            const filters = [
              state.shapesHue && `hue-rotate(${state.shapesHue}deg)`,
              blur && `blur(${blur}px)`,
              // What is in front of the mockup casts its shadow on it.
              depth > 0 && `drop-shadow(0 ${0.012 * px}px ${0.02 * px}px rgba(0, 0, 0, 0.32))`,
            ]
            return (
              <img
                key={slot}
                src={shapePicture(findShapeSet(state.shapesSet).id, piece.id, mini)}
                alt=""
                draggable={false}
                className="absolute max-w-none aspect-square"
                style={{
                  left: along('x', x, width, spread, scale, (stray.offsetX / 100) * width * slide),
                  top: along('y', y, height, 1, scale, (stray.offsetY / 100) * height * slide),
                  width: (size / 100) * px,
                  opacity: opacity < 1 ? opacity : undefined,
                  transform: `translate(-50%, -50%) rotate(${rotate}deg)`,
                  filter: filters.filter(Boolean).join(' ') || undefined,
                }}
              />
            )
          })}
      </div>
    </div>
  )
}

/** The composition in small: the mockup is a card, and every piece a button. */
const MINI = { width: 200, height: 108, card: { width: 69, height: 55 }, x: 1.24, y: 0.84, reach: 104 }

function Miniature({ state, chosen, current, onPick }: { state: MockupState; /** Place whose piece is being changed. */ chosen: number | null; current: boolean; onPick: (slot: number, button: HTMLElement) => void }) {
  const [x, y] = [MINI.width / 2, 48]
  return (
    <div inert={!current} className="relative shrink-0" style={{ width: MINI.width, height: MINI.height }}>
      <span aria-hidden className="absolute z-[1] rounded-[6px] bg-[linear-gradient(#262626,#141414)] shadow-[0_0_0_0.5px_rgba(240,240,240,0.16)]" style={{ width: MINI.card.width, height: MINI.card.height, left: x - MINI.card.width / 2, top: y - MINI.card.height / 2 }} />
      {placeShapes(state).map(({ slot, piece, x: dx, y: dy, size, rotate, depth }) => (
        <button
          key={slot}
          type="button"
          title={`${piece.label}: cambiar por otra`}
          aria-label={`${piece.label}: cambiar por otra`}
          aria-haspopup="dialog"
          aria-expanded={chosen === slot}
          onClick={(e) => onPick(slot, e.currentTarget)}
          className={cx('absolute aspect-square rounded-full transition-[opacity,scale] hover:scale-110 active:scale-95', chosen !== null && chosen !== slot && 'opacity-40')}
          style={{ left: x + (dx - 50) * MINI.x, top: y + (dy - 50) * MINI.y, width: (size / 100) * MINI.reach, translate: '-50% -50%', zIndex: depth > 0 ? 2 : 0 }}
        >
          <img src={shapePicture(findShapeSet(state.shapesSet).id, piece.id, true)} alt="" draggable={false} className="w-full" style={{ rotate: `${rotate}deg`, filter: state.shapesHue ? `hue-rotate(${state.shapesHue}deg)` : undefined }} />
        </button>
      ))}
    </div>
  )
}

/** All the compositions in a row, one of them in sight. */
function Carousel() {
  const { state, update } = useStudio()
  const anchor = useRef<HTMLElement>(null)
  const [chosen, setChosen] = useState<number | null>(null)
  const close = useCallback(() => setChosen(null), [])
  const count = SHAPE_COMPOSITIONS.length
  const current = ((state.shapesComposition % count) + count) % count
  const show = (index: number) => {
    close()
    update(composeShapes(state, index))
  }
  const set = findShapeSet(state.shapesSet)
  const placed = placeShapes(state).find(({ slot }) => slot === chosen)
  const arrow = 'absolute top-6 z-10 grid place-items-center w-8 h-12 rounded-[8px] bg-[var(--over)] transition-colors hover:bg-[var(--active)] active:scale-95'
  return (
    <div role="group" aria-label="Composiciones" className="relative overflow-hidden" style={{ height: MINI.height }}>
      <div className="flex transition-transform duration-300 ease-out" style={{ transform: `translateX(${-current * MINI.width}px)` }}>
        {SHAPE_COMPOSITIONS.map((_, i) => (
          <Miniature
            key={i}
            state={{ ...state, ...composeShapes(state, i) }}
            current={i === current}
            chosen={i === current ? chosen : null}
            onPick={(slot, button) => {
              anchor.current = button
              setChosen((open) => (open === slot ? null : slot))
            }}
          />
        ))}
      </div>
      {current > 0 && (
        <button type="button" aria-label="Composición anterior" title="Composición anterior" onClick={() => show(current - 1)} className={cx(arrow, 'left-0')}>
          <IconChevronLeft size={18} />
        </button>
      )}
      {current < count - 1 && (
        <button type="button" aria-label="Composición siguiente" title="Composición siguiente" onClick={() => show(current + 1)} className={cx(arrow, 'right-0')}>
          <IconChevronRight size={18} />
        </button>
      )}
      <div className="absolute inset-x-0 bottom-0 z-10 flex justify-center pointer-events-none">
        {SHAPE_COMPOSITIONS.map((_, i) => (
          <button key={i} type="button" aria-label={`Composición ${i + 1}`} title={`Composición ${i + 1}`} aria-pressed={i === current} onClick={() => show(i)} className="group p-[3px] pointer-events-auto">
            <span className={cx('block size-1.5 rounded-full transition-colors', i === current ? 'bg-[var(--ink)]' : 'bg-[#4a4a4a] group-hover:bg-[#808080]')} />
          </button>
        ))}
      </div>
      <Popover open={placed !== undefined} onClose={close} anchor={anchor} at={`${current}-${chosen}`} side="bottom" width={220} title="Piezas del juego" bare>
        <div role="group" aria-label={`Piezas de ${set.label}`} className="p-[10px] grid grid-cols-4 gap-[7px]">
          {set.pieces.map((piece, i) => (
            <PieceTile key={piece.id} set={set.id} piece={piece} hue={state.shapesHue} active={piece.id === placed?.piece.id} onClick={() => chosen !== null && update(putShape(state, chosen, i))} />
          ))}
        </div>
      </Popover>
    </div>
  )
}

const PieceTile = ({ set, piece, label = piece.label, hue = 0, active, onClick }: { set: ShapeSetId; piece: ShapePiece; label?: string; hue?: number; active: boolean; onClick: () => void }) => (
  <Tile title={label} active={active} onClick={onClick} height={45}>
    <img src={shapePicture(set, piece.id, true)} alt="" draggable={false} className="absolute inset-0 m-auto h-9" style={hue ? { filter: `hue-rotate(${hue}deg)` } : undefined} />
  </Tile>
)

export function ShapeOptions() {
  const { state, update } = useStudio()
  return (
    <>
      <div role="group" aria-label="Juegos de formas" className="grid grid-cols-4 gap-[7px]">
        {SHAPE_SETS.map(({ id, label, pieces }) => (
          <PieceTile key={id} set={id} piece={pieces[0]} label={label} active={state.shapesSet === id} onClick={() => update({ shapesSet: id, shapesHue: 0 })} />
        ))}
      </div>
      <Divider />
      <p className="-mb-1 text-center text-[11px] leading-[14px] font-normal text-[var(--ink-2)]">Toca una forma para cambiarla</p>
      <Carousel />
      <WideButton onClick={() => update(shuffleShapes(state))} className="rounded-[6px]">
        <IconDice size={17} />
        Al azar
      </WideButton>
      <Slider label="Tono" min={-180} max={180} value={state.shapesHue} reset={0} format={(v) => `${v}°`} disabled={state.shapesSet === 'chrome'} onChange={(shapesHue) => update({ shapesHue })} />
    </>
  )
}
