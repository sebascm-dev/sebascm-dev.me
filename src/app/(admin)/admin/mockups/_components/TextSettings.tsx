'use client'

// Style of a line of text, or of the words of it that are selected.

import { createElement, useEffect, useRef, useState, type ReactNode } from 'react'
import { IconBold, IconDots, IconHighlight, IconItalic, IconMoodPlus, IconPhotoPlus, IconSearch, IconSelector, IconSparkles, IconTexture } from '@tabler/icons-react'
import {
  HIGHLIGHTS,
  HIGHLIGHT_COLORS,
  INK_GRADIENTS,
  TEXT_COLORS,
  TEXT_FONTS,
  TEXT_GRADIENTS,
  TEXT_LIMITS,
  TEXT_WEIGHTS,
  clearStyles,
  findFont,
  fontFamily,
  fontWeight,
  highlightLook,
  insertIcon,
  isFlat,
  isInk,
  labelOf,
  lineHeightOf,
  rangeStyle,
  readableOver,
  styleRange,
  toggledBold,
  trackingOf,
  trimRange,
  wholeWords,
  type FontId,
  type Highlight,
  type RunStyle,
  type TextIcon,
  type TextItem,
} from '@/lib/mockup'
import { toast } from '@/lib/toast'
import css from './studio.module.css'
import { ColorPicker } from './ColorPicker'
import { highlightColor, magicInksFor } from './TextView'
import { readIcon } from './media'
import { canPaint, swatch } from './painter'
import { searchIcons } from './textIcons'
import { Popover, RING, Section, Segmented, Slider, SwatchGrid, Toggle, WideButton, cx, useFilePicker, usePopover } from './ui'
import { useStudio } from './useStudio'

type Paint = { id: string; label: string }

const plain = (color: string): Paint => ({ id: color, label: color })
const COLORS = TEXT_COLORS.map(plain)
const COLORS_AND_GRADIENTS = [...COLORS, ...TEXT_GRADIENTS.map((id, i) => ({ id, label: `Degradado ${i + 1}` }))]
const FONT_GROUPS = [...new Set(TEXT_FONTS.map((font) => font.group))]
/** Drawn as they are; every paint of the text is a CSS background. */
const itself = ({ id }: Paint) => id

const WHEEL = 'conic-gradient(from 90deg, #ff5b5b, #ffd34f, #5bff8f, #4fd8ff, #8f5bff, #ff5bd0, #ff5b5b)'

/** First tile of a row of colours: any other one. */
function CustomColor({ label, value, active, onChange }: { label: string; value: string; active: boolean; onChange: (hex: string) => void }) {
  const { ref, open, toggle, close } = usePopover()
  const { palette } = useStudio()
  return (
    <>
      <button ref={ref} type="button" title="Color a medida" aria-label="Color a medida" aria-expanded={open} onClick={toggle} className={cx('relative h-9 rounded-[10px] transition-transform hover:scale-[1.06]', active && RING)} style={{ background: WHEEL }}>
        {active && <span className="absolute inset-[7px] rounded-[5px] shadow-[0_0_0_1.5px_#fff]" style={{ background: value }} />}
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={220} title={label}>
        <ColorPicker label={label} value={value} onChange={onChange} swatches={palette} />
      </Popover>
    </>
  )
}

// ─── Font ───────────────────────────────────────────────────────────────────

function FontList({ value, onPick }: { value: FontId; onPick: (id: FontId) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'center' }), [])
  return (
    <div ref={ref} role="radiogroup" aria-label="Fuente" className={cx(css.thinScroll, 'max-h-[min(460px,60vh)] -mr-2 pr-2 grid gap-px')}>
      {FONT_GROUPS.map((group) => (
        <div key={group} className="grid gap-px">
          <p className="px-2.5 pt-2 pb-1 text-[11px] text-[var(--ink-3)]">{group}</p>
          {TEXT_FONTS.filter((font) => font.group === group).map((font) => (
            <button
              key={font.id}
              type="button"
              role="radio"
              aria-checked={value === font.id}
              onClick={() => onPick(font.id)}
              className={cx('h-9 px-2.5 text-left text-[17px] font-normal truncate rounded-[10px] hover:bg-[#222]', value === font.id && 'bg-[var(--active)]')}
              style={{ fontFamily: fontFamily(font.id) }}
            >
              {font.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

function FontButton({ value, onPick }: { value: FontId; onPick: (id: FontId) => void }) {
  const { ref, open, toggle, close } = usePopover()
  return (
    <>
      <button ref={ref} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} className="w-full h-11 pl-1.5 pr-2.5 flex items-center gap-2.5 rounded-[13px] bg-[var(--control)] text-left transition-colors hover:bg-[#141414]">
        <span className="size-8 shrink-0 grid place-items-center rounded-[9px] bg-[var(--active)] text-[16px] leading-none font-normal" style={{ fontFamily: fontFamily(value) }} aria-hidden>
          Aa
        </span>
        <span className="min-w-0 flex-1 truncate text-[14px]">{findFont(value).label}</span>
        <IconSelector size={15} className="shrink-0 text-[var(--ink-3)]" />
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="right" align="start" width={248} title="Fuente">
        <FontList value={value} onPick={onPick} />
      </Popover>
    </>
  )
}

// ─── Format ─────────────────────────────────────────────────────────────────

function FormatButton({ label, active, className, ...props }: { label: string; active: boolean } & React.ComponentProps<'button'>) {
  return <button type="button" title={label} aria-label={label} aria-pressed={active} className={cx('h-7 grid place-items-center rounded-[9px] transition-colors enabled:hover:text-[var(--ink)] disabled:opacity-30', active ? 'bg-[var(--active)]' : 'text-[var(--ink-2)]', className)} {...props} />
}

/** A word with the highlight behind, as it will look on the canvas. */
function HighlightSample({ id, color }: Highlight & { color: string }) {
  const { background, overhang, radius, textShadow } = highlightLook(id, color)
  const covered = id === 'pill' || id === 'marker' || id === 'scribble'
  return (
    <span className="absolute inset-0 grid place-items-center text-[17px] font-bold tracking-[-0.03em]">
      <span style={{ background: background ?? undefined, padding: `${overhang.y}em ${overhang.x + 0.06}em`, borderRadius: radius ? `${radius}em` : undefined, textShadow: textShadow ?? undefined, lineHeight: 1.2, color: covered ? readableOver(color, '#ffffff') : '#ffffff' }}>Aa</span>
    </span>
  )
}

function HighlightButton({ value, onChange }: { value: Highlight | undefined; onChange: (highlight: Highlight | undefined) => void }) {
  const { ref, open, toggle, close } = usePopover()
  const [unfolded, setUnfolded] = useState(false)
  const { palette } = useStudio()
  const brand = highlightColor(palette)
  const color = value?.color ?? null
  const paints: Paint[] = [{ id: 'auto', label: 'El de la captura' }, ...HIGHLIGHT_COLORS.map(plain)]
  return (
    <>
      <FormatButton ref={ref} label="Resaltar" active={open || value !== undefined} onClick={toggle} aria-haspopup="dialog">
        <IconHighlight size={16} />
      </FormatButton>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={220} title="Resaltar">
        <div className="grid grid-cols-3 gap-2">
          {HIGHLIGHTS.map(({ id, label }) => {
            const active = value?.id === id
            return (
              <button key={id} type="button" title={active ? `Quitar ${label.toLowerCase()}` : label} aria-label={label} aria-pressed={active} onClick={() => onChange(active ? undefined : { id, color })} className="group text-center">
                <span className={cx('relative block h-[42px] overflow-hidden rounded-[12px] bg-[var(--control)] transition group-hover:brightness-125 group-active:scale-[0.97]', active && RING)}>
                  <HighlightSample id={id} color={color ?? brand} />
                </span>
                <span className={cx('mt-1 block text-[11px] leading-[14px]', active ? 'text-[var(--ink)]' : 'text-[var(--ink-2)]')}>{label}</span>
              </button>
            )
          })}
        </div>
        <SwatchGrid
          label="Color del resaltado"
          options={paints}
          value={value && (color === null || HIGHLIGHT_COLORS.includes(color)) ? (color ?? 'auto') : null}
          picture={({ id }) => (id === 'auto' ? brand : id)}
          onPick={({ id }) => onChange({ id: value?.id ?? 'marker', color: id === 'auto' ? null : id })}
          open={unfolded}
          onToggle={() => setUnfolded((o) => !o)}
          lead={<CustomColor label="Color del resaltado" value={color ?? brand} active={color !== null && !HIGHLIGHT_COLORS.includes(color)} onChange={(hex) => onChange({ id: value?.id ?? 'marker', color: hex })} />}
        />
      </Popover>
    </>
  )
}

function FineSettings({ item, onChange }: { item: TextItem; onChange: (patch: Partial<TextItem>) => void }) {
  const { ref, open, toggle, close } = usePopover()
  const { weights } = findFont(item.fontId)
  return (
    <>
      <FormatButton ref={ref} label="Más ajustes" active={open} onClick={toggle} aria-haspopup="dialog">
        <IconDots size={16} />
      </FormatButton>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={220} title="Más ajustes">
        {weights.length > 1 && <Segmented label="Grosor" options={TEXT_WEIGHTS.filter((w) => weights.includes(w.id)).map(({ id, label }) => ({ id, label }))} value={fontWeight(item.fontId, item.weight)} onChange={(weight) => onChange({ weight })} />}
        <Slider label="Interlineado" {...TEXT_LIMITS.lineHeight} step={0.01} value={lineHeightOf(item)} reset={lineHeightOf({ ...item, lineHeight: null })} format={(v) => `${v.toFixed(2).replace('.', ',')} em`} onChange={(lineHeight) => onChange({ lineHeight })} />
        <Slider label="Entre letras" {...TEXT_LIMITS.tracking} step={0.005} value={trackingOf(item)} reset={trackingOf({ ...item, tracking: null })} format={(v) => `${v.toFixed(3).replace('.', ',')} em`} onChange={(tracking) => onChange({ tracking })} />
        <Slider label="Opacidad" min={0} max={100} value={item.opacity} reset={100} format={(v) => `${v} %`} onChange={(opacity) => onChange({ opacity })} />
        <Toggle label="Mayúsculas" checked={item.uppercase} onChange={(uppercase) => onChange({ uppercase })} />
      </Popover>
    </>
  )
}

// ─── Magic ──────────────────────────────────────────────────────────────────

/** Fills painted with the colours of the screenshot: gradients and textures. */
function MagicInks({ item, onChange }: { item: TextItem; onChange: (patch: Pick<TextItem, 'fill' | 'depth'>) => void }) {
  const { palette } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const inks = magicInksFor(palette)
  const gradients = inks.slice(0, INK_GRADIENTS)
  const textures = inks.slice(INK_GRADIENTS)
  const chosen = textures.find((ink) => ink.id === item.fill)
  const tile = 'relative h-9 rounded-[10px] transition-transform hover:scale-[1.06] active:scale-95'
  return (
    <Section
      title={
        <span className="flex items-center gap-1">
          Magic
          <IconSparkles size={13} className="text-[#ff6b8b]" />
        </span>
      }
    >
      <div className="grid grid-cols-5 gap-1.5">
        {gradients.map((ink) => (
          <button key={ink.id} type="button" title={ink.label} aria-label={ink.label} aria-pressed={item.fill === ink.id} onClick={() => onChange({ fill: ink.id, depth: 0 })} className={cx(tile, item.fill === ink.id && RING)} style={{ background: swatch(ink) }} />
        ))}
        {canPaint() && (
          <button ref={ref} type="button" title="Texturas" aria-label="Texturas" aria-haspopup="dialog" aria-expanded={open} onClick={toggle} className={cx(tile, 'grid place-items-center text-white', chosen && RING)} style={{ background: swatch(chosen ?? textures[0]) }}>
            <IconTexture size={16} className="drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" />
          </button>
        )}
      </div>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={220} title="Texturas">
        <div className="grid grid-cols-3 gap-2">
          {textures.map((ink) => {
            const active = item.fill === ink.id
            return (
              <button key={ink.id} type="button" aria-label={ink.label} aria-pressed={active} onClick={() => onChange({ fill: ink.id, depth: chosen ? item.depth : 50 })} className="group text-center">
                <span className={cx('block h-[42px] rounded-[12px] transition group-hover:brightness-110 group-active:scale-[0.97]', active && RING)} style={{ background: swatch(ink) }} />
                <span className={cx('mt-1 block truncate text-[11px] leading-[14px]', active ? 'text-[var(--ink)]' : 'text-[var(--ink-2)]')}>{ink.label}</span>
              </button>
            )
          })}
        </div>
        <Slider label="Relieve" min={0} max={100} value={chosen ? item.depth : 50} reset={50} onChange={(depth) => onChange({ fill: chosen?.id ?? textures[0].id, depth })} />
      </Popover>
    </Section>
  )
}

// ─── Icons ──────────────────────────────────────────────────────────────────

function IconPicker({ onPick }: { onPick: (icon: TextIcon) => void }) {
  const { ref, open, toggle, close } = usePopover()
  const [source, setSource] = useState<TextIcon['kind']>('symbol')
  const [query, setQuery] = useState('')
  const picker = useFilePicker(async (file) => {
    try {
      onPick({ kind: 'image', src: await readIcon(file) })
    } catch {
      toast.error('No se ha podido leer la imagen.')
    }
  })
  const groups = searchIcons(query)
  return (
    <>
      {picker.input}
      <WideButton ref={ref} onClick={toggle} active={open} aria-haspopup="dialog">
        <IconMoodPlus size={15} />
        Insertar icono
      </WideButton>
      <Popover open={open} onClose={close} anchor={ref} side="right" align="end" width={280} title="Insertar icono">
        <Segmented
          label="Qué insertar"
          options={[
            { id: 'symbol' as const, label: 'Icono' },
            { id: 'image' as const, label: 'Imagen' },
          ]}
          value={source}
          onChange={setSource}
        />
        {source === 'symbol' ? (
          <>
            <label className="h-[34px] px-3 flex items-center gap-2 rounded-[12px] bg-[var(--control)] text-[var(--ink-3)]">
              <IconSearch size={15} />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar: flecha, pago, reloj…" aria-label="Buscar un icono" className="w-full min-w-0 bg-transparent text-[13px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-3)] select-text" />
            </label>
            <div className={cx(css.thinScroll, 'h-[300px] -mr-2 pr-2 content-start grid gap-2')}>
              {groups.map(({ label, icons }) => (
                <div key={label}>
                  <p className="pb-1 text-[11px] text-[var(--ink-3)]">{label}</p>
                  <div className="grid grid-cols-7 gap-1">
                    {icons.map(([name, icon, keywords]) => (
                      <button key={name} type="button" title={keywords.split(' ')[0]} aria-label={`Insertar ${keywords.split(' ')[0]}`} onClick={() => onPick({ kind: 'symbol', name })} className="aspect-square grid place-items-center rounded-[9px] bg-[var(--control)] transition-colors hover:bg-[var(--active)] active:scale-95">
                        {createElement(icon, { size: 18, stroke: 1.75 })}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {groups.length === 0 && <p className="pt-24 text-center text-[12px] text-[var(--ink-3)]">No hay ningún icono con ese nombre.</p>}
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={picker.open}
            className="h-36 grid place-content-center justify-items-center gap-1 rounded-[14px] border border-dashed border-[#444] bg-[var(--control)] text-[13px] hover:border-[#777]"
          >
            <IconPhotoPlus size={22} className="text-[var(--ink-3)]" />
            Elegir una imagen
            <span className="text-[11px] text-[var(--ink-3)]">Se escribe a la altura del texto</span>
          </button>
        )}
      </Popover>
    </>
  )
}

// ─── Panel ──────────────────────────────────────────────────────────────────

/** What the settings change of the selected words, or of a whole line. */
export type TextPart = { from: number; to: number } | null

/** Words selected inside a line, if any. */
export function usePart(item: TextItem | undefined): TextPart {
  const { textRange } = useStudio()
  if (!item || textRange?.id !== item.id) return null
  const [from, to] = trimRange(item.content, textRange.from, textRange.to)
  return from < to ? { from, to } : null
}

export const partTitle = (item: TextItem, part: TextPart) => (part ? `«${labelOf(item.content.slice(part.from, part.to))}»` : 'Estilo del texto')

function PaintRow({ label, paints, value, onPick, lead }: { label: string; paints: Paint[]; value: string; onPick: (fill: string) => void; lead?: ReactNode }) {
  const [open, setOpen] = useState(false)
  return <SwatchGrid label={label} options={paints} value={value} picture={itself} onPick={({ id }) => onPick(id)} open={open} onToggle={() => setOpen((o) => !o)} lead={lead} />
}

export function TextSettings({ item }: { item: TextItem }) {
  const { changeText, updateText, palette, textRangeRef, setTextRange } = useStudio()
  const part = usePart(item)
  const own = rangeStyle(item, part?.from ?? 0, part?.to ?? item.content.length)
  const { fontId, weight, italic, fill }: Required<Pick<RunStyle, 'fontId' | 'weight' | 'italic' | 'fill'>> = part ? { ...item, ...own } : item

  /** Restyles the selected words. Without any, the whole line, all alike. */
  const dress = (patch: Partial<Pick<TextItem, 'fontId' | 'weight' | 'italic' | 'fill' | 'depth'>>) =>
    changeText(item.id, (t) => (part ? styleRange(t, part.from, part.to, patch) : { ...clearStyles(t, Object.keys(patch) as (keyof RunStyle)[]), ...patch }), Object.keys(patch).join())

  const setHighlight = (highlight: Highlight | undefined) =>
    changeText(
      item.id,
      (t) => {
        const [from, to] = part ? wholeWords(t.content, part.from, part.to) : [0, t.content.length]
        return styleRange(t, from, to, { highlight })
      },
      'highlight',
    )

  const insert = (icon: TextIcon) => {
    const caret = textRangeRef.current
    const at = caret?.id === item.id ? Math.min(caret.to, item.content.length) : item.content.length
    changeText(item.id, (t) => insertIcon(t, at, icon))
    setTextRange({ id: item.id, from: at + 1, to: at + 1 })
  }

  const bold = toggledBold(fontId, weight)
  const paints = palette.map(plain)
  const listed = palette.includes(fill) || COLORS_AND_GRADIENTS.some((paint) => paint.id === fill)
  return (
    <>
      <FontButton value={fontId} onPick={(id) => dress({ fontId: id })} />
      {!part && <Slider label="Tamaño" {...TEXT_LIMITS.size} step={0.1} value={item.size} reset={5.2} format={(v) => v.toFixed(1).replace('.', ',')} onChange={(size) => updateText(item.id, { size })} />}
      <div className={cx('grid gap-0.5 p-[3px] rounded-[12px] bg-[var(--control)]', part ? 'grid-cols-3' : 'grid-cols-4')}>
        <HighlightButton value={own.highlight} onChange={setHighlight} />
        <FormatButton label={bold === null ? 'Esta fuente no tiene negrita' : 'Negrita'} active={fontWeight(fontId, weight) === 700 && bold !== null} disabled={bold === null} onClick={() => dress({ weight: bold ?? undefined })}>
          <IconBold size={16} />
        </FormatButton>
        <FormatButton label="Cursiva" active={italic} onClick={() => dress({ italic: !italic })}>
          <IconItalic size={16} />
        </FormatButton>
        {!part && <FineSettings item={item} onChange={(patch) => (patch.weight ? dress({ weight: patch.weight }) : updateText(item.id, patch))} />}
      </div>

      {!part && <MagicInks item={item} onChange={dress} />}
      <Section title="Color">
        {paints.length > 0 && <PaintRow label="Colores de la captura" paints={paints} value={fill} onPick={(id) => dress({ fill: id })} />}
        <PaintRow
          label="Colores"
          paints={part ? COLORS : COLORS_AND_GRADIENTS}
          value={fill}
          onPick={(id) => dress({ fill: id })}
          lead={<CustomColor label="Color del texto" value={isFlat(fill) ? fill : '#ffffff'} active={!listed && !isInk(fill)} onChange={(hex) => dress({ fill: hex })} />}
        />
      </Section>
      <IconPicker onPick={insert} />
    </>
  )
}
