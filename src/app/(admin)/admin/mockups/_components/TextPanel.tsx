'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import {
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconArrowsLeftRight,
  IconChevronDown,
  IconChevronUp,
  IconDots,
  IconLayoutAlignBottom,
  IconLayoutAlignMiddle,
  IconLayoutAlignTop,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react'
import { DEFAULT_MOCKUP_STATE, GAP_RANGE, TEXT_LIMITS, createText, heldClip, labelOf, lineHeightOf, patchHeldClip, roomNear, takenSides, textClips, textSide, type TextAlign, type TextItem, type TextPosition, type TextVerticalAlign } from '@/lib/mockup'
import { toast } from '@/lib/toast'
import { addText } from './gestures'
import { useClockHandle } from './player'
import { TextSettings, lettersOf } from './TextSettings'
import { focusLine } from './TextView'
import { Divider, HideDelete, MenuItem, MoreButton, Popover, RING, Section, Segmented, Slider, Tile, Vacant, Veiled, cx, usePopover } from './ui'
import { useClips } from './useClips'
import { useStudio } from './useStudio'

const POSITIONS: { id: TextPosition; label: string }[] = [
  { id: 'left', label: 'Izq.' },
  { id: 'top', label: 'Arriba' },
  { id: 'right', label: 'Dcha.' },
  { id: 'bottom', label: 'Abajo' },
]

const ALIGNMENTS: { id: TextAlign; label: ReactNode; title: string }[] = [
  { id: 'left', label: <IconAlignLeft size={16} />, title: 'Alinear a la izquierda' },
  { id: 'center', label: <IconAlignCenter size={16} />, title: 'Centrar' },
  { id: 'right', label: <IconAlignRight size={16} />, title: 'Alinear a la derecha' },
]

/** Width of a block of text at one side of the mockup, in % of the canvas. */
const WIDTH_RANGE = { min: 10, max: 82 }

const VERTICAL: { id: TextVerticalAlign; label: ReactNode; title: string }[] = [
  { id: 'start', label: <IconLayoutAlignTop size={16} />, title: 'Arriba' },
  { id: 'center', label: <IconLayoutAlignMiddle size={16} />, title: 'En medio' },
  { id: 'end', label: <IconLayoutAlignBottom size={16} />, title: 'Abajo' },
]

/** Gaps to the mockup that share the canvas out evenly, and that keep the text next to it. */
const EVEN = 100
const { gapToMockup: GROUPED } = DEFAULT_MOCKUP_STATE
const isEven = (gap: number) => gap > (EVEN + GROUPED) / 2

/** The place of the text on the canvas, further in when it goes next to the mockup. */
function PositionPicture({ id, together }: { id: TextPosition; together: boolean }) {
  const side = id === 'left' || id === 'right'
  return (
    <span
      className={cx('absolute grid place-items-center rounded-[7px] bg-[rgba(240,240,240,0.12)] text-[9px] leading-none font-semibold text-[var(--ink)] transition-[inset]', side ? 'inset-y-1 w-5' : 'inset-x-1 h-5')}
      style={{ [id]: together ? 9 : 4 }}
    >
      Aa
    </span>
  )
}

/** Where the text goes. Pressing the chosen side again brings it to the mockup, or shares the canvas out. */
function Positions() {
  const { state, update } = useStudio()
  const chosen = textSide(state)
  const taken = takenSides(state.home)
  const even = isEven(state.gapToMockup)
  return (
    <div className="grid grid-cols-4 gap-[7px]">
      {POSITIONS.map(({ id, label }) => {
        const active = chosen === id
        return (
          <div key={id} className="group/side relative">
            <Tile
              label={label}
              title={active ? `${label}: ${even ? 'juntar con el mockup' : 'repartir el espacio'}` : label}
              height={45}
              active={active}
              disabled={taken.includes(id)}
              onClick={() => update(active ? { gapToMockup: even ? GROUPED : EVEN } : { textPosition: id, gapToMockup: EVEN })}
            >
              <PositionPicture id={id} together={active && !even} />
            </Tile>
            {active && (
              <span aria-hidden className="absolute -top-[5px] -right-[5px] size-[18px] grid place-items-center rounded-full border-2 border-[var(--panel)] bg-[#2c2c2c] pointer-events-none transition-colors group-hover/side:bg-[#f0f0f0] group-hover/side:text-black">
                <IconArrowsLeftRight size={9} stroke={2.6} />
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Goes on writing a line on the canvas: from its end or, a new one, over all of it. */
function useWrite() {
  const { canvasRef, selectText, showWords } = useStudio()
  return ({ id, content }: TextItem, over = false) => {
    // The line has to be on the canvas, and still, for the caret to go there.
    flushSync(() => {
      showWords()
      selectText(id)
    })
    focusLine(canvasRef.current, { id, from: over ? 0 : content.length, to: content.length })
  }
}

/** Size of a line in the list, which follows that of the canvas from afar. */
const listSize = ({ size }: TextItem) => Math.min(30, Math.max(14, size * 6 - 4))

function LineMenu({ index }: { index: number }) {
  const { state, setState, selectText } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const move = (to: number) => {
    setState((s) => {
      const texts = [...s.texts]
      ;[texts[index], texts[to]] = [texts[to], texts[index]]
      return { ...s, texts }
    })
    close()
  }
  const arrow = 'h-[52px] grid place-content-center justify-items-center gap-0.5 rounded-[10px] text-[12px] text-[var(--ink-2)] enabled:hover:bg-[#2c2c2c] enabled:hover:text-[var(--ink)] disabled:opacity-35'
  return (
    <>
      <button
        ref={ref}
        type="button"
        title="Mover o eliminar"
        aria-label={`Mover o eliminar el texto ${index + 1}`}
        aria-expanded={open}
        onClick={() => {
          selectText(null)
          toggle()
        }}
        className={cx('absolute -top-1.5 -right-1.5 size-7 grid place-items-center rounded-full bg-[var(--control)] transition-opacity hover:bg-[#222] focus-visible:opacity-100 group-hover:opacity-100', !open && 'opacity-0')}
      >
        <IconDots size={16} />
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="corner" width={184} title={`Texto ${index + 1}`} bare>
        <div className="p-2 grid gap-2">
          <div className="grid grid-cols-2 gap-1">
            <button type="button" className={arrow} disabled={index === 0} onClick={() => move(index - 1)}>
              <IconChevronUp size={20} />
              Subir
            </button>
            <button type="button" className={arrow} disabled={index === state.texts.length - 1} onClick={() => move(index + 1)}>
              <IconChevronDown size={20} />
              Bajar
            </button>
          </div>
          <Divider />
          <MenuItem danger onClick={() => setState((s) => ({ ...s, texts: s.texts.filter((_, i) => i !== index) }))}>
            <IconTrash size={17} />
            Eliminar
          </MenuItem>
        </div>
      </Popover>
    </>
  )
}

/** The lines as they are written, to choose the one to go on with. */
function TextList() {
  const { state, selectedTextId, selectText } = useStudio()
  const write = useWrite()
  const add = useAddText()
  const rowRef = useRef<HTMLDivElement>(null)
  const selected = state.texts.find((t) => t.id === selectedTextId)
  return (
    <div className="p-1.5 grid grid-cols-1 gap-1.5 rounded-[15px] bg-[var(--control)]">
      {state.texts.map((item, i) => (
        <div key={item.id} ref={item.id === selectedTextId ? rowRef : undefined} className="group relative min-w-0">
          <button
            type="button"
            data-keep-popover
            aria-label={`Texto ${i + 1}: ${labelOf(item.content) || 'vacío'}`}
            aria-pressed={item.id === selectedTextId}
            onClick={() => write(item)}
            className={cx('block w-full min-h-10 p-2 rounded-[9px] text-left transition-colors hover:bg-[#171717]', item.id === selectedTextId ? RING : 'shadow-[inset_0_0_0_1px_rgba(240,240,240,0.08)]')}
          >
            <span className={cx('line-clamp-4 break-words', !item.content.trim() && 'opacity-40')} style={{ ...lettersOf(item), fontSize: listSize(item), lineHeight: lineHeightOf(item) }}>
              {labelOf(item.content) || 'Escribe aquí'}
            </span>
          </button>
          <LineMenu index={i} />
        </div>
      ))}
      {state.texts.length < TEXT_LIMITS.count && (
        <button type="button" data-keep-popover onClick={add} className="h-8 px-2.5 flex items-center gap-1.5 rounded-[9px] text-[14px] text-[var(--ink-2)] transition-colors hover:bg-[#1c1c1c] hover:text-[var(--ink)]">
          <IconPlus size={18} />
          Nuevo texto
        </button>
      )}
      <Popover open={Boolean(selected)} onClose={() => selectText(null)} anchor={rowRef} at={selectedTextId} side="bottom" align="start" width={220} title="Estilo del texto" bare keepFocus>
        {selected && <TextSettings key={selected.id} item={selected} />}
      </Popover>
    </div>
  )
}

/** Adds a line that follows the style of the last one, and starts writing it. */
function useAddText() {
  const { state, setState } = useStudio()
  const write = useWrite()
  return () => {
    const last = state.texts.at(-1)
    const item = last ? createText('Otra línea', { fontId: last.fontId, fill: last.fill, depth: last.depth, size: 2.4, weight: 400 }) : createText('Tu título aquí')
    flushSync(() => setState((s) => ({ ...s, texts: [...s.texts, item], hideText: false })))
    write(item, true)
  }
}

/** Adds the first text to a slide of a film, where the film is, and starts writing it. */
function useAddClip() {
  const studio = useStudio()
  const clock = useClockHandle()
  const write = useWrite()
  return () => {
    const { slide } = studio
    const { moment } = clock.get()
    const room = roomNear(textClips(slide), moment.slideId === slide.id ? moment.at : 0, slide.animation.duration)
    if (!room) return toast.error('No queda sitio en la pista.')
    const [first] = flushSync(() => addText(studio, slide, room))
    write(first, true)
  }
}

export function TextPanel() {
  const { doc, slide, state, update, updateSlide } = useStudio()
  const addLine = useAddText()
  const addClip = useAddClip()
  // In an animated document each text comes and goes on its own.
  const clip = doc.animated ? heldClip(slide) : null

  if (state.texts.length === 0) return <Vacant icon={<span className="text-[27px] font-normal">Aa</span>} color="var(--text)" title="Texto" hint={doc.animated ? 'Escribe y anima palabras' : 'Escribe un título con estilo'} onAdd={doc.animated ? addClip : addLine} />
  return (
    <Veiled
      on={state.hideText || Boolean(clip?.hidden)}
      title="El texto está oculto"
      onShow={() => (clip ? updateSlide((s) => patchHeldClip({ ...s, state: { ...s.state, hideText: false } }, { hidden: false })) : update({ hideText: false }))}
    >
      <TextBlockSettings />
    </Veiled>
  )
}

/** Where the texts go. The canvas points them out while the pointer is here. */
function Placing() {
  const { state, update, setTextPointed } = useStudio()
  useEffect(() => () => setTextPointed(false), [setTextPointed])
  const side = textSide(state)
  const beside = side === 'left' || side === 'right'
  return (
    <div onPointerEnter={() => setTextPointed(true)} onPointerLeave={() => setTextPointed(false)}>
      <Section
        title="Posición"
        action={
          <MoreButton plain title="Posición del texto">
            <Slider label="Hasta el mockup" {...GAP_RANGE} value={state.gapToMockup} reset={GROUPED} format={(v) => `${v} %`} onChange={(gapToMockup) => update({ gapToMockup })} />
          </MoreButton>
        }
      >
        <Positions />
        <Segmented label="Alineación horizontal" options={ALIGNMENTS} value={state.textAlign} onChange={(textAlign) => update({ textAlign })} />
        {beside && (
          <>
            <Segmented label="Alineación vertical" options={VERTICAL} value={state.textVerticalAlign} onChange={(textVerticalAlign) => update({ textVerticalAlign })} />
            <div className="grid grid-cols-[1fr_51px] gap-1.5">
              <Slider label="Ancho" {...WIDTH_RANGE} value={state.textWidth ?? WIDTH_RANGE.min} format={(v) => (state.textWidth === null ? 'Auto' : `${v} %`)} onChange={(textWidth) => update({ textWidth })} />
              <button
                type="button"
                aria-pressed={state.textWidth === null}
                title="Ajustar el ancho al texto"
                onClick={() => update({ textWidth: null })}
                className={cx('h-[34px] rounded-[12px] text-[12px] transition-colors active:scale-95', state.textWidth === null ? 'bg-[#f0f0f0] text-black' : 'bg-[var(--control)] hover:bg-[#222]')}
              >
                Auto
              </button>
            </div>
          </>
        )}
      </Section>
    </div>
  )
}

function TextBlockSettings() {
  const { doc, state, update, textOverflow } = useStudio()
  const clips = useClips()
  return (
    <div className="grid grid-cols-1 gap-5">
      <Section
        title="Textos"
        action={
          <MoreButton plain title="Entre textos">
            <Slider label="Separación" min={0} max={60} value={state.textGap} reset={10} onChange={(textGap) => update({ textGap })} />
          </MoreButton>
        }
      >
        <Slider label="Tamaño" min={10} max={150} value={state.textSize} reset={50} format={(v) => `${v} %`} onChange={(textSize) => update({ textSize })} />
        {textOverflow && (
          <p role="status" className="px-1 text-[11px] leading-[15px] text-[#ffb340]">
            El texto se sale de la zona segura. Bájale el tamaño o acorta la frase.
          </p>
        )}
        <TextList />
      </Section>

      <Placing />

      <Divider />
      {doc.animated ? <HideDelete onHide={clips.toggle} onDelete={clips.remove} /> : <HideDelete onHide={() => update({ hideText: true })} onDelete={() => update({ texts: [] })} />}
    </div>
  )
}
