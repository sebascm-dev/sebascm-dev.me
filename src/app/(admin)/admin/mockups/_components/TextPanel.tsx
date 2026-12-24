'use client'

import { useRef, type ReactNode } from 'react'
import {
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconLayoutAlignBottom,
  IconLayoutAlignMiddle,
  IconLayoutAlignTop,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react'
import { TEXT_LIMITS, createText, fontFamily, labelOf, rewrite, type TextAlign, type TextPosition, type TextVerticalAlign } from '@/lib/mockup'
import { TextSettings, partTitle, usePart } from './TextSettings'
import { Divider, HideDelete, MoreButton, Popover, RING, Section, Segmented, Slider, Tile, Toggle, Veiled, cx } from './ui'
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

const VERTICAL: { id: TextVerticalAlign; label: ReactNode; title: string }[] = [
  { id: 'start', label: <IconLayoutAlignTop size={16} />, title: 'Arriba' },
  { id: 'center', label: <IconLayoutAlignMiddle size={16} />, title: 'En medio' },
  { id: 'end', label: <IconLayoutAlignBottom size={16} />, title: 'Abajo' },
]

const DIRECTION: Record<TextPosition, string> = { left: 'flex-row', top: 'flex-col', right: 'flex-row-reverse', bottom: 'flex-col-reverse' }

/** The text and the mockup in miniature, together or each on its side. */
function PositionPicture({ id, spread }: { id: TextPosition; spread: boolean }) {
  const side = id === 'left' || id === 'right'
  return (
    <span className={cx('absolute inset-0 flex items-center text-[var(--ink)]', DIRECTION[id], spread ? 'justify-between' : 'justify-center', side ? 'px-[5px] gap-[3px]' : 'py-[6px] gap-[3px]')}>
      <span className="text-[9px] leading-none font-semibold">Aa</span>
      <span className={cx('rounded-[2.5px] bg-[#4a4a4a]', side ? 'w-[9px] h-[18px]' : 'w-[18px] h-[13px]')} />
    </span>
  )
}

function TextList() {
  const { state, setState, changeText, selectedTextId, selectText, setTextRange } = useStudio()
  const rowRef = useRef<HTMLDivElement>(null)
  const selected = state.texts.find((t) => t.id === selectedTextId)
  const part = usePart(selected)
  return (
    <>
      {state.texts.map((item, i) => (
        <div
          key={item.id}
          ref={item.id === selectedTextId ? rowRef : undefined}
          data-keep-popover
          className={cx('group h-[34px] flex items-center rounded-[12px] bg-[var(--control)]', item.id === selectedTextId && RING)}
        >
          <input
            value={labelOf(item.content)}
            aria-label={`Texto ${i + 1}`}
            onFocus={() => {
              selectText(item.id)
              // From here the whole line is edited, not the words that were selected.
              setTextRange(null)
            }}
            onChange={(e) => {
              const label = e.target.value
              changeText(item.id, (t) => rewrite(t, label), 'content')
            }}
            className="min-w-0 flex-1 h-full pl-3 bg-transparent text-[14px] font-normal outline-none select-text"
            style={{ fontFamily: fontFamily(item.fontId) }}
          />
          <button
            type="button"
            aria-label={`Eliminar el texto ${i + 1}`}
            title="Eliminar"
            onClick={() => setState((s) => ({ ...s, texts: s.texts.filter((t) => t.id !== item.id) }))}
            className="size-7 mr-1 shrink-0 grid place-items-center rounded-[8px] text-[var(--ink-3)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#2c2c2c] hover:text-[#ff5a5a]"
          >
            <IconTrash size={14} />
          </button>
        </div>
      ))}
      <Popover open={Boolean(selected)} onClose={() => selectText(null)} anchor={rowRef} at={selectedTextId} side="bottom" align="start" width={220} title={selected ? partTitle(selected, part) : ''} keepFocus>
        {selected && <TextSettings key={selected.id} item={selected} />}
      </Popover>
    </>
  )
}

/** Adds a line that follows the style of the last one, and starts editing it. */
function useAddText() {
  const { state, setState, selectText, setTextRange } = useStudio()
  return () => {
    const last = state.texts.at(-1)
    const item = last ? createText('Otra línea', { fontId: last.fontId, fill: last.fill, depth: last.depth, size: 2.4, weight: 400 }) : createText('Tu título aquí')
    setState((s) => ({ ...s, texts: [...s.texts, item], hideText: false }))
    selectText(item.id)
    setTextRange(null)
  }
}

export function TextPanel() {
  const { state, update } = useStudio()
  const add = useAddText()

  if (state.texts.length === 0) {
    return (
      <div className="h-full min-h-72 grid place-content-center justify-items-center gap-1 text-center">
        <span className="text-[30px] leading-none font-semibold text-[var(--text)]" aria-hidden>
          Aa
        </span>
        <p className="mt-2 text-[14px]">Texto</p>
        <p className="max-w-40 text-[12px] leading-4 text-[var(--ink-3)]">Escribe un título y dale estilo.</p>
        <button type="button" onClick={add} className="mt-3 h-8 px-4 rounded-full bg-[var(--text)] text-[13px] text-black hover:brightness-110">
          + Añadir
        </button>
      </div>
    )
  }
  return (
    <Veiled on={state.hideText} title="El texto está oculto" onShow={() => update({ hideText: false })}>
      <TextBlockSettings />
    </Veiled>
  )
}

function TextBlockSettings() {
  const { state, update, textOverflow } = useStudio()
  const add = useAddText()
  const side = state.textPosition === 'left' || state.textPosition === 'right'
  return (
    <div className="grid grid-cols-1 gap-5">
      <Section
        title="Textos"
        action={
          <MoreButton title="Entre textos">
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
        <div className="grid grid-cols-1 gap-1.5">
          <TextList />
          {state.texts.length < TEXT_LIMITS.count && (
            <button type="button" data-keep-popover onClick={add} className="h-[34px] px-3 flex items-center gap-2 rounded-[12px] text-[13px] text-[var(--ink-3)] shadow-[inset_0_0_0_1px_rgba(240,240,240,0.1)] hover:text-[var(--ink)]">
              <IconPlus size={14} />
              Nuevo texto
            </button>
          )}
        </div>
      </Section>

      <Section
        title="Posición"
        action={
          <MoreButton title="Posición del texto" width={220}>
            <Slider label="Hasta el mockup" min={0} max={300} value={state.textMockupGap} reset={100} format={(v) => `${v} %`} onChange={(textMockupGap) => update({ textMockupGap })} />
            <Segmented label="Alineación horizontal" options={ALIGNMENTS} value={state.textAlign} onChange={(textAlign) => update({ textAlign })} />
            {side && <Segmented label="Alineación vertical" options={VERTICAL} value={state.textVerticalAlign} onChange={(textVerticalAlign) => update({ textVerticalAlign })} />}
            <Toggle label="Ancho automático" checked={state.textWidth === null} onChange={(auto) => update({ textWidth: auto ? null : side ? 35 : 60 })} />
            {state.textWidth !== null && <Slider label="Ancho" min={10} max={82} value={state.textWidth} format={(v) => `${v} %`} onChange={(textWidth) => update({ textWidth })} />}
          </MoreButton>
        }
      >
        <div className="grid grid-cols-4 gap-2">
          {POSITIONS.map(({ id, label }) => {
            const active = state.textPosition === id
            return (
              <Tile
                key={id}
                label={label}
                title={active ? (state.textSpread ? `${label}: juntar con el mockup` : `${label}: repartir a los lados`) : label}
                height={42}
                active={active}
                onClick={() => update(active ? { textSpread: !state.textSpread } : { textPosition: id })}
              >
                <PositionPicture id={id} spread={state.textSpread} />
              </Tile>
            )
          })}
        </div>
      </Section>

      <Divider />
      <HideDelete onHide={() => update({ hideText: true })} onDelete={() => update({ texts: [] })} />
    </div>
  )
}
