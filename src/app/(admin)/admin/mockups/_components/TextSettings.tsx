'use client'

// Style of a line of text, or of some of its words.

import { createElement, useEffect, useRef, useState, type CSSProperties } from 'react'
import { IconBold, IconDots, IconHighlight, IconItalic, IconPhotoPlus, IconSearch, IconSelector, IconSparkles, IconSquareRoundedPlus } from '@tabler/icons-react'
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
  readableOver,
  sharedStyle,
  styleSpans,
  toggledBold,
  trackingOf,
  trimRange,
  wholeWords,
  wordsOf,
  type FontId,
  type Highlight,
  type RunStyle,
  type TextIcon,
  type TextItem,
  type TextSpan,
} from '@/lib/mockup'
import { toast } from '@/lib/toast'
import css from './studio.module.css'
import { ColorPicker } from './ColorPicker'
import { highlightColor, magicInksFor } from './TextView'
import { readIcon } from './media'
import { canPaint, swatch } from './painter'
import { searchIcons } from './textIcons'
import { Divider, MoreButton, Popover, RING, Section, Segmented, Slider, SwatchGrid, Tile, Toggle, cx, useFilePicker, usePopover } from './ui'
import { useStudio } from './useStudio'

type Paint = { id: string; label: string }

const plain = (color: string): Paint => ({ id: color, label: color })
const COLORS = TEXT_COLORS.map(plain)
const COLORS_AND_GRADIENTS = [...COLORS, ...TEXT_GRADIENTS.map((id, i) => ({ id, label: `Degradado ${i + 1}` }))]
const FONT_GROUPS = [...new Set(TEXT_FONTS.map((font) => font.group))]
/** Drawn as they are; every paint of the text is a CSS background. */
const itself = ({ id }: Paint) => id

const WHEEL = 'conic-gradient(from 90deg, #ff5b5b, #ffd34f, #5bff8f, #4fd8ff, #8f5bff, #ff5bd0, #ff5b5b)'

/** Letters of the panel dressed like those of the canvas. */
export const lettersOf = (item: TextItem): CSSProperties => ({
  fontFamily: fontFamily(item.fontId),
  fontWeight: fontWeight(item.fontId, item.weight),
  fontStyle: item.italic ? 'italic' : undefined,
  textTransform: item.uppercase ? 'uppercase' : undefined,
  letterSpacing: `${trackingOf(item)}em`,
})

/** First of a row of colours: any other one. */
function CustomColor({ label, value, active, onChange }: { label: string; value: string; active: boolean; onChange: (hex: string) => void }) {
  const { ref, open, toggle, close } = usePopover()
  const { palette } = useStudio()
  return (
    <>
      <button ref={ref} type="button" title="Color a medida" aria-label="Color a medida" aria-expanded={open} onClick={toggle} className={cx('relative rounded-full transition-transform hover:scale-[1.06]', active && RING)} style={{ background: WHEEL }}>
        {active && <span className="absolute inset-[7px] rounded-full shadow-[0_0_0_1.5px_#fff]" style={{ background: value }} />}
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={220} title={label}>
        <ColorPicker label={label} value={value} onChange={onChange} swatches={palette} />
      </Popover>
    </>
  )
}

// ─── Words ──────────────────────────────────────────────────────────────────

/**
 * The words that the settings change: some picked in the panel, or what is
 * selected on the canvas. None of them stands for the whole line.
 */
function useWords(item: TextItem) {
  const { textRange, setTextRange } = useStudio()
  const [picked, setPicked] = useState<number[]>([])
  const words = wordsOf(item.content)
  const onCanvas = textRange?.id === item.id
  // Going back to the canvas lets go of the words picked here.
  if (onCanvas && picked.length > 0) setPicked([])

  const [from, to] = onCanvas ? trimRange(item.content, textRange.from, textRange.to) : [0, 0]
  const [start, end] = trimRange(item.content, 0, item.content.length)
  const selected = from < to && (from > start || to < end)
  const isOn = (index: number) => (selected ? words[index].from < to && words[index].to > from : picked.includes(index))
  const on = words.flatMap((_, index) => (isOn(index) ? [index] : []))
  const spans: TextSpan[] = selected ? [{ from, to }] : on.map((index) => words[index])

  const pick = (next: number[]) => {
    setPicked(next)
    setTextRange(null)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }
  return { words, on, spans, pick }
}

/** One button per word, to dress some of them apart. */
function Words({ item, words, on, onPick }: { item: TextItem; words: TextSpan[]; on: number[]; onPick: (words: number[]) => void }) {
  return (
    <div className="grid gap-2">
      <div className="h-5 flex items-center justify-between font-medium text-[var(--ink-2)]">
        <h2 className="text-[14px]">{on.length === 0 ? 'Estilo de todo' : on.length === 1 ? 'Estilo de 1 palabra' : `Estilo de ${on.length} palabras`}</h2>
        {on.length > 0 && (
          <button type="button" onClick={() => onPick([])} className="h-5 px-1.5 rounded-[6px] bg-[rgba(240,240,240,0.06)] text-[12px] leading-5 hover:text-[var(--ink)]">
            Todo
          </button>
        )}
      </div>
      <div role="group" aria-label="Palabras" className={cx(css.thinScroll, 'max-h-[116px] flex flex-wrap gap-1')}>
        {words.map(({ from, to }, index) => {
          const active = on.includes(index)
          return (
            <button
              key={from}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(active ? on.filter((i) => i !== index) : [...on, index])}
              className={cx('max-w-full h-[26px] px-1.5 truncate rounded-[8px] text-[17px] leading-[26px] shadow-[inset_0_0_0_1px_rgba(240,240,240,0.1)] transition-colors', active ? 'bg-[#575757]' : 'hover:bg-[var(--active)]')}
              style={lettersOf(item)}
            >
              {labelOf(item.content.slice(from, to))}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ─── Font ───────────────────────────────────────────────────────────────────

const weightLabel = (id: number) => TEXT_WEIGHTS.find((weight) => weight.id === id)?.label
/** The weights a font comes in, from the lightest to the boldest. */
const weightsLabel = (weights: readonly number[]) => [...new Set([weights[0], weights[weights.length - 1]])].map(weightLabel).join(' – ')

function FontList({ value, onPick }: { value: FontId; onPick: (id: FontId) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Not returned: browsers have begun to answer with a promise, which React would take for the clean-up.
    ref.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'center' })
  }, [])
  return (
    <div ref={ref} role="radiogroup" aria-label="Fuente" className={cx(css.thinScroll, 'max-h-[440px] p-1.5 grid gap-1')}>
      {FONT_GROUPS.map((group) => (
        <div key={group} className="grid gap-[3px]">
          <p className="px-2 pt-2 pb-0.5 text-[14px] leading-[18px] font-medium text-[var(--ink-2)]">{group}</p>
          {TEXT_FONTS.filter((font) => font.group === group).map((font) => (
            <button
              key={font.id}
              type="button"
              role="radio"
              aria-checked={value === font.id}
              onClick={() => onPick(font.id)}
              className={cx('h-[59px] px-2.5 min-w-0 grid content-center gap-[3px] text-left rounded-[8px] hover:bg-[var(--over)]', value === font.id && 'bg-[var(--active)]')}
            >
              <span className="truncate text-[19px] leading-[26px]" style={{ fontFamily: fontFamily(font.id), fontWeight: fontWeight(font.id, 500) }}>
                {font.label}
              </span>
              <span className="text-[11px] leading-[14px] font-normal text-[var(--ink-3)]">{weightsLabel(font.weights)}</span>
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
      <button ref={ref} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} className="w-full h-12 px-3.5 flex items-center gap-3 rounded-[8px] bg-[var(--control)] text-left transition-colors hover:bg-[var(--over)]">
        <span className="w-7 shrink-0 text-center text-[24px] leading-none font-normal" style={{ fontFamily: fontFamily(value) }} aria-hidden>
          Aa
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] leading-[18px] font-medium">Fuente</span>
          <span className="block truncate text-[10px] leading-[14px] text-[var(--ink-3)]">{findFont(value).label}</span>
        </span>
        <IconSelector size={18} className="-mr-1 shrink-0 text-[var(--ink-2)]" />
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="under" width={248} title="Fuente" bare>
        <FontList value={value} onPick={onPick} />
      </Popover>
    </>
  )
}

// ─── Format ─────────────────────────────────────────────────────────────────

function FormatButton({ label, active, className, ...props }: { label: string; active: boolean } & React.ComponentProps<'button'>) {
  return <button type="button" title={label} aria-label={label} aria-pressed={active} className={cx('h-8 grid place-items-center rounded-[8px] transition-colors active:scale-95 disabled:opacity-40', active ? 'bg-[#f0f0f0] text-black' : 'bg-[var(--control)] text-[var(--ink-2)] enabled:hover:bg-[var(--over)] enabled:hover:text-[var(--ink)]', className)} {...props} />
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
        <IconHighlight size={18} />
      </FormatButton>
      <Popover open={open} onClose={close} anchor={ref} side="corner" width={220} title="Resaltar" bare>
        <div className="p-2.5 grid gap-3">
          <Section title="Resaltar">
            <div className="grid grid-cols-3 gap-2">
              {HIGHLIGHTS.map(({ id, label }) => {
                const active = value?.id === id
                return (
                  <Tile key={id} label={label} title={active ? `Quitar ${label.toLowerCase()}` : label} height={44} active={active} onClick={() => onChange(active ? undefined : { id, color })}>
                    <HighlightSample id={id} color={color ?? brand} />
                  </Tile>
                )
              })}
            </div>
          </Section>
          <Section title="Color" strong>
            <SwatchGrid
              round
              label="Color del resaltado"
              options={paints}
              value={value && (color === null || HIGHLIGHT_COLORS.includes(color)) ? (color ?? 'auto') : null}
              picture={({ id }) => (id === 'auto' ? brand : id)}
              onPick={({ id }) => onChange({ id: value?.id ?? 'marker', color: id === 'auto' ? null : id })}
              open={unfolded}
              onToggle={() => setUnfolded((o) => !o)}
              lead={<CustomColor label="Color del resaltado" value={color ?? brand} active={color !== null && !HIGHLIGHT_COLORS.includes(color)} onChange={(hex) => onChange({ id: value?.id ?? 'marker', color: hex })} />}
            />
          </Section>
        </div>
      </Popover>
    </>
  )
}

function FineSettings({ item, onChange }: { item: TextItem; onChange: (patch: Partial<TextItem>) => void }) {
  const { ref, open, toggle, close } = usePopover()
  const { weights } = findFont(item.fontId)
  const weight = fontWeight(item.fontId, item.weight)
  return (
    <>
      <FormatButton ref={ref} label="Más ajustes" active={open} onClick={toggle} aria-haspopup="dialog">
        <IconDots size={18} />
      </FormatButton>
      <Popover open={open} onClose={close} anchor={ref} side="corner" width={220} title="Más ajustes" bare>
        <div className="p-2.5 grid gap-2.5">
          {weights.length > 1 && (
            <Section title="Grosor">
              <div className="grid grid-cols-4 gap-[7px]">
                {TEXT_WEIGHTS.filter(({ id }) => weights.includes(id)).map(({ id, label }) => (
                  <Tile key={id} label={label} height={32} active={weight === id} onClick={() => onChange({ weight: id })}>
                    <span className="absolute inset-0 grid place-items-center text-[15px]" style={{ fontFamily: fontFamily(item.fontId), fontWeight: id }}>
                      Aa
                    </span>
                  </Tile>
                ))}
              </div>
            </Section>
          )}
          <Slider label="Interlineado" {...TEXT_LIMITS.lineHeight} step={0.01} value={lineHeightOf(item)} reset={lineHeightOf({ ...item, lineHeight: null })} format={(v) => `${v.toFixed(2).replace('.', ',')} em`} onChange={(lineHeight) => onChange({ lineHeight })} />
          <Slider label="Entre letras" {...TEXT_LIMITS.tracking} step={0.005} value={trackingOf(item)} reset={trackingOf({ ...item, tracking: null })} format={(v) => `${v.toFixed(3).replace('.', ',')} em`} onChange={(tracking) => onChange({ tracking })} />
          <Slider label="Opacidad" min={0} max={100} value={item.opacity} reset={100} format={(v) => `${v} %`} onChange={(opacity) => onChange({ opacity })} />
          <Toggle label="Mayúsculas" checked={item.uppercase} onChange={(uppercase) => onChange({ uppercase })} />
        </div>
      </Popover>
    </>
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
      <button ref={ref} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} className={cx('w-full h-[34px] flex items-center justify-center gap-1.5 rounded-[8px] text-[14px] transition-colors hover:bg-[var(--over)] active:scale-[0.98]', open ? 'bg-[var(--over)]' : 'bg-[var(--control)]')}>
        <IconSquareRoundedPlus size={18} />
        Insertar icono
      </button>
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
            <label className="h-[34px] px-3 flex items-center gap-2 rounded-[8px] bg-[var(--control)] text-[var(--ink-3)]">
              <IconSearch size={15} />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar: flecha, pago, reloj…" aria-label="Buscar un icono" className="w-full min-w-0 bg-transparent text-[13px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-3)] select-text" />
            </label>
            <div className={cx(css.thinScroll, 'h-[300px] -mr-2 pr-2 content-start grid gap-2')}>
              {groups.map(({ label, icons }) => (
                <div key={label}>
                  <p className="pb-1 text-[11px] text-[var(--ink-3)]">{label}</p>
                  <div className="grid grid-cols-7 gap-1">
                    {icons.map(([name, icon, keywords]) => (
                      <button key={name} type="button" title={keywords.split(' ')[0]} aria-label={`Insertar ${keywords.split(' ')[0]}`} onClick={() => onPick({ kind: 'symbol', name })} className="aspect-square grid place-items-center rounded-[6px] bg-[var(--control)] transition-colors hover:bg-[var(--active)] active:scale-95">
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
            className="h-36 grid place-content-center justify-items-center gap-1 rounded-[10px] border border-dashed border-[#444] bg-[var(--control)] text-[13px] hover:border-[#777]"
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

function PaintRow<T extends Paint>({ picture, ...row }: Omit<Parameters<typeof SwatchGrid<T>>[0], 'open' | 'onToggle' | 'round'>) {
  const [open, setOpen] = useState(false)
  return <SwatchGrid round picture={picture} open={open} onToggle={() => setOpen((o) => !o)} {...row} />
}

export function TextSettings({ item }: { item: TextItem }) {
  const { changeText, updateText, palette, textRangeRef, setTextRange } = useStudio()
  const { words, on, spans, pick } = useWords(item)
  const whole = spans.length === 0
  const line: TextSpan = { from: 0, to: item.content.length }
  const own = sharedStyle(item, whole ? [line] : spans)
  const { fontId, weight, italic, fill }: Required<Pick<RunStyle, 'fontId' | 'weight' | 'italic' | 'fill'>> = whole ? item : { ...item, ...own }

  /** Restyles the chosen words. Without any, the whole line, all alike. */
  const dress = (patch: Partial<Pick<TextItem, 'fontId' | 'weight' | 'italic' | 'fill'>>) =>
    changeText(item.id, (t) => (whole ? { ...clearStyles(t, Object.keys(patch) as (keyof RunStyle)[]), ...patch } : styleSpans(t, spans, patch)), Object.keys(patch).join())

  const setHighlight = (highlight: Highlight | undefined) =>
    changeText(
      item.id,
      (t) => {
        const grown = spans.map(({ from, to }) => wholeWords(t.content, from, to)).map(([from, to]) => ({ from, to }))
        return styleSpans(t, whole ? [line] : grown, { highlight })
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
  const inks = canPaint() ? magicInksFor(palette) : magicInksFor(palette).slice(0, INK_GRADIENTS)
  const paints = palette.map(plain)
  const colors = whole ? COLORS_AND_GRADIENTS : COLORS
  const listed = palette.includes(fill) || COLORS_AND_GRADIENTS.some((paint) => paint.id === fill)
  const paint = ({ id }: Paint) => dress({ fill: id })
  return (
    <div className="p-2.5 grid grid-cols-1 gap-2.5">
      {words.length > 1 && (
        <>
          <Words item={item} words={words} on={on} onPick={pick} />
          <Divider />
        </>
      )}
      <FontButton value={fontId} onPick={(id) => dress({ fontId: id })} />
      {whole && <Slider label="Tamaño" {...TEXT_LIMITS.size} step={0.1} value={item.size} reset={5.2} format={(v) => v.toFixed(1).replace('.', ',')} onChange={(size) => updateText(item.id, { size })} />}
      <div className={cx('grid gap-[7px]', whole ? 'grid-cols-4' : 'grid-cols-3')}>
        <HighlightButton value={own.highlight} onChange={setHighlight} />
        <FormatButton label={bold === null ? 'Esta fuente no tiene negrita' : 'Negrita'} active={fontWeight(fontId, weight) === 700 && bold !== null} disabled={bold === null} onClick={() => dress({ weight: bold ?? undefined })}>
          <IconBold size={18} stroke={2.8} />
        </FormatButton>
        <FormatButton label="Cursiva" active={italic} onClick={() => dress({ italic: !italic })}>
          <IconItalic size={18} />
        </FormatButton>
        {whole && <FineSettings item={item} onChange={(patch) => (patch.weight ? dress({ weight: patch.weight }) : updateText(item.id, patch))} />}
      </div>
      <Divider />

      {(whole || paints.length > 0) && (
        <Section
          strong
          title={
            <span className="flex items-center gap-1">
              Magic
              <IconSparkles size={13} className="text-[#ff6b8b]" />
            </span>
          }
          action={
            whole && (
              <MoreButton plain title="Relieve de Magic">
                <Slider label="Relieve" min={0} max={100} value={item.depth} reset={50} disabled={!isInk(item.fill)} onChange={(depth) => updateText(item.id, { depth })} />
              </MoreButton>
            )
          }
        >
          {whole && <PaintRow label="Degradados y texturas" options={inks} value={fill} picture={swatch} onPick={paint} />}
          {paints.length > 0 && <PaintRow label="Colores de la captura" options={paints} value={fill} picture={itself} onPick={paint} />}
        </Section>
      )}
      <Section title="Colores" strong>
        <PaintRow
          label="Colores"
          options={colors}
          value={fill}
          picture={itself}
          onPick={paint}
          lead={<CustomColor label="Color del texto" value={isFlat(fill) ? fill : '#ffffff'} active={!listed && !isInk(fill)} onChange={(hex) => dress({ fill: hex })} />}
        />
      </Section>
      <IconPicker onPick={insert} />
    </div>
  )
}
