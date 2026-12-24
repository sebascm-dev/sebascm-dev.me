'use client'

import { useRef } from 'react'
import {
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconBold,
  IconItalic,
  IconLayoutAlignBottom,
  IconLayoutAlignMiddle,
  IconLayoutAlignTop,
  IconLetterCase,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react'
import { TEXT_COLORS, TEXT_FONTS, TEXT_GRADIENTS, TEXT_LIMITS, TEXT_SYMBOLS, createText, fontFamily, isGradient, type TextAlign, type TextItem, type TextPosition, type TextVerticalAlign } from '@/lib/mockup'
import css from './studio.module.css'
import { ColorField, Divider, HideDelete, MoreButton, Popover, RING, Section, Segmented, Slider, Toggle, cx } from './ui'
import { useStudio } from './useStudio'

const POSITIONS: { id: TextPosition; label: string }[] = [
  { id: 'left', label: 'Izq.' },
  { id: 'top', label: 'Arriba' },
  { id: 'right', label: 'Dcha.' },
  { id: 'bottom', label: 'Abajo' },
]

const ALIGNMENTS: { id: TextAlign; label: React.ReactNode; title: string }[] = [
  { id: 'left', label: <IconAlignLeft size={16} />, title: 'Alinear a la izquierda' },
  { id: 'center', label: <IconAlignCenter size={16} />, title: 'Centrar' },
  { id: 'right', label: <IconAlignRight size={16} />, title: 'Alinear a la derecha' },
]

const VERTICAL: { id: TextVerticalAlign; label: React.ReactNode; title: string }[] = [
  { id: 'start', label: <IconLayoutAlignTop size={16} />, title: 'Arriba' },
  { id: 'center', label: <IconLayoutAlignMiddle size={16} />, title: 'En medio' },
  { id: 'end', label: <IconLayoutAlignBottom size={16} />, title: 'Abajo' },
]

function FormatButton({ label, active, onClick, children }: { label: string; active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={active} onClick={onClick} className={cx('h-[28px] grid place-items-center rounded-[9px] transition-colors hover:text-[var(--ink)]', active ? 'bg-[var(--active)]' : 'text-[var(--ink-3)]')}>
      {children}
    </button>
  )
}

/** Everything about one line of text; opens next to it in the list. */
function TextSettings({ item }: { item: TextItem }) {
  const { updateText } = useStudio()
  const set = (patch: Partial<TextItem>) => updateText(item.id, patch)
  const paint = (fill: string, label: string) => (
    <button key={fill} type="button" title={label} aria-label={label} aria-pressed={item.fill === fill} onClick={() => set({ fill })} className={cx('h-7 rounded-[9px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)] hover:scale-105 transition-transform', item.fill === fill && RING)} style={{ background: fill }} />
  )
  return (
    <>
      <Section title="Fuente">
        <div role="radiogroup" aria-label="Fuente" className={cx(css.thinScroll, 'h-[156px] p-1 rounded-[12px] bg-[var(--control)] grid gap-px')}>
          {TEXT_FONTS.map((font) => (
            <button
              key={font.id}
              type="button"
              role="radio"
              aria-checked={item.fontId === font.id}
              onClick={() => set({ fontId: font.id })}
              className={cx('h-8 px-2.5 text-left text-[15px] font-normal rounded-[9px] hover:bg-[#1c1c1c]', item.fontId === font.id && 'bg-[var(--active)]')}
              style={{ fontFamily: fontFamily(font.id) }}
            >
              {font.label}
            </button>
          ))}
        </div>
        <Slider label="Tamaño" min={TEXT_LIMITS.size.min} max={TEXT_LIMITS.size.max} step={0.1} value={item.size} reset={5.2} format={(v) => v.toFixed(1)} onChange={(size) => set({ size })} />
        <div className="grid grid-cols-3 gap-0.5 p-[3px] rounded-[12px] bg-[var(--control)]">
          <FormatButton label="Negrita" active={item.bold} onClick={() => set({ bold: !item.bold })}>
            <IconBold size={16} />
          </FormatButton>
          <FormatButton label="Cursiva" active={item.italic} onClick={() => set({ italic: !item.italic })}>
            <IconItalic size={16} />
          </FormatButton>
          <FormatButton label="Mayúsculas" active={item.uppercase} onClick={() => set({ uppercase: !item.uppercase })}>
            <IconLetterCase size={16} />
          </FormatButton>
        </div>
      </Section>
      <Section title="Color">
        <div className="grid grid-cols-8 gap-1.5">{TEXT_COLORS.map((color) => paint(color, color))}</div>
        <ColorField label="Color a medida" value={isGradient(item.fill) ? '#ffffff' : item.fill} onChange={(fill) => set({ fill })} />
        <Slider label="Opacidad" min={0} max={100} value={item.opacity} reset={100} onChange={(opacity) => set({ opacity })} />
      </Section>
      <Section title="Degradado">
        <div className="grid grid-cols-4 gap-1.5">{TEXT_GRADIENTS.map((gradient, i) => paint(gradient, `Degradado ${i + 1}`))}</div>
      </Section>
      <Section title="Símbolos">
        <div className="grid grid-cols-9 gap-1">
          {TEXT_SYMBOLS.map((symbol) => (
            <button key={symbol} type="button" aria-label={`Añadir ${symbol}`} onClick={() => set({ content: `${item.content.trimEnd()} ${symbol}`.trimStart() })} className="h-6 grid place-items-center rounded-[7px] bg-[var(--control)] text-[13px] hover:bg-[var(--active)]">
              {symbol}
            </button>
          ))}
        </div>
      </Section>
    </>
  )
}

export function TextPanel() {
  const { state, update, setState, updateText, selectedTextId, selectText } = useStudio()
  const listRef = useRef<HTMLDivElement>(null)
  const selected = state.texts.find((t) => t.id === selectedTextId)
  const side = state.textPosition === 'left' || state.textPosition === 'right'

  const add = () => {
    const last = state.texts[state.texts.length - 1]
    const item = last ? createText('Otra línea', { fontId: last.fontId, fill: last.fill, size: 2.4, bold: false }) : createText('Tu título aquí')
    setState((s) => ({ ...s, texts: [...s.texts, item], hideText: false }))
    selectText(item.id)
  }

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
    <div className="grid grid-cols-1 gap-5">
      <Section
        title="Textos"
        action={
          <MoreButton title="Ajustes del texto">
            <Slider label="Entre líneas" min={0} max={60} value={state.textGap} reset={10} onChange={(textGap) => update({ textGap })} />
          </MoreButton>
        }
      >
        <Slider label="Tamaño" min={10} max={150} value={state.textSize} reset={50} format={(v) => `${v} %`} onChange={(textSize) => update({ textSize })} />
        <div ref={listRef} className="grid grid-cols-1 gap-1.5">
          {state.texts.map((item, i) => (
            <div key={item.id} className={cx('group flex items-center rounded-[12px] bg-[var(--control)]', item.id === selectedTextId && RING)}>
              <input
                value={item.content.replace(/\n/g, ' ')}
                aria-label={`Texto ${i + 1}`}
                onFocus={() => selectText(item.id)}
                onChange={(e) => updateText(item.id, { content: e.target.value })}
                className="min-w-0 flex-1 h-[34px] pl-3 bg-transparent text-[13px] outline-none select-text"
              />
              <button type="button" aria-label={`Eliminar el texto ${i + 1}`} title="Eliminar" onClick={() => setState((s) => ({ ...s, texts: s.texts.filter((t) => t.id !== item.id) }))} className="size-7 mr-1 shrink-0 grid place-items-center rounded-[8px] text-[var(--ink-3)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#2c2c2c] hover:text-[#ff5a5a]">
                <IconTrash size={14} />
              </button>
            </div>
          ))}
          {state.texts.length < TEXT_LIMITS.count && (
            <button type="button" onClick={add} className="h-[34px] px-3 flex items-center gap-2 rounded-[12px] text-[13px] text-[var(--ink-3)] shadow-[inset_0_0_0_1px_rgba(240,240,240,0.1)] hover:text-[var(--ink)]">
              <IconPlus size={14} />
              Nuevo texto
            </button>
          )}
        </div>
        <Popover open={Boolean(selected)} onClose={() => selectText(null)} anchor={listRef} side="right" width={264} title="Estilo del texto" align="start">
          {selected && <TextSettings item={selected} />}
        </Popover>
      </Section>

      <Section
        title="Posición"
        action={
          <MoreButton title="Separación">
            <Slider label="Hasta el mockup" min={0} max={300} value={state.textMockupGap} reset={100} format={(v) => `${v} %`} onChange={(textMockupGap) => update({ textMockupGap })} />
          </MoreButton>
        }
      >
        <Segmented label="Posición respecto al mockup" options={POSITIONS} value={state.textPosition} onChange={(textPosition) => update({ textPosition })} />
      </Section>

      <Section title="Alineación">
        <Segmented label="Alineación horizontal" options={ALIGNMENTS} value={state.textAlign} onChange={(textAlign) => update({ textAlign })} />
        {side && <Segmented label="Alineación vertical" options={VERTICAL} value={state.textVerticalAlign} onChange={(textVerticalAlign) => update({ textVerticalAlign })} />}
      </Section>

      <Section title="Ancho">
        <Toggle label="Automático" checked={state.textWidth === null} onChange={(auto) => update({ textWidth: auto ? null : side ? 35 : 60 })} />
        {state.textWidth !== null && <Slider label="Ancho" min={10} max={82} value={state.textWidth} format={(v) => `${v} %`} onChange={(textWidth) => update({ textWidth })} />}
      </Section>

      <Divider />
      <HideDelete hidden={state.hideText} onToggle={() => update({ hideText: !state.hideText })} onDelete={() => update({ texts: [] })} />
    </div>
  )
}
