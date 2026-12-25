'use client'

/* eslint-disable @next/next/no-img-element */
// Icons uploaded by the user are in-memory data URLs; next/image adds nothing.

// Text layers of the canvas: how each line is painted and, on the canvas being
// edited, how it is typed in and selected.

import { createElement, memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import {
  ICON_CHAR,
  PLAIN,
  analysePalette,
  averageColor,
  buildMagicInks,
  coversText,
  fontFamily,
  fontWeight,
  fromRuns,
  highlightLook,
  inkRun,
  isFlat,
  isGradient,
  isInk,
  lineHeightOf,
  readableOver,
  textReferenceWidth,
  textRuns,
  textSide,
  trackingOf,
  wordStyle,
  type BackgroundPreset,
  type FontId,
  type MockupState,
  type RunStyle,
  type TextAlign,
  type TextItem,
  type TextPose,
  type TextRun,
  type TextWeight,
} from '@/lib/mockup'
import { paintImage } from './painter'
import { Pieces, WIPE_ROOM, countPieces, pieceStyle, useCuts, wipeOf, type Cut, type Fragment } from './TextPieces'
import { textIcon } from './textIcons'

/** Widest an automatic text block grows, in % of the canvas. */
const TEXT_MAX_WIDTH = { side: 42, stacked: 82 }
/** Shape of the picture behind the letters: that of a title. */
const INK_SIZE = { width: 1200, height: 400 }
/** Highlights of a slide without a screenshot to take the colour from. */
const DEFAULT_HIGHLIGHT = '#ff3b30'

/** Characters selected in a line; equal ends are the caret. */
export type TextRange = { id: string; from: number; to: number }

export type TextHandlers = {
  onTextChange: (id: string, change: Pick<TextItem, 'content' | 'marks'>) => void
  /** @param moving It is in pieces, and nothing can be written in it yet. */
  onTextSelect: (id: string, moving?: boolean) => void
  onTextRange: (range: TextRange) => void
  onTextOverflow: (overflows: boolean) => void
  selectedTextId: string | null
  /** Where the caret or the selection is; read when the words are rebuilt. */
  range: RefObject<TextRange | null>
}

const inkCache = new WeakMap<string[], BackgroundPreset[]>()
export function magicInksFor(palette: string[]): BackgroundPreset[] {
  let inks = inkCache.get(palette)
  if (!inks) inkCache.set(palette, (inks = buildMagicInks(palette)))
  return inks
}

/** What shows through the letters of a line, in px from its corner. */
type Fill = { image: string; x: number; y: number; width: number; height: number }

const inkFallback = ({ painting }: BackgroundPreset) => `linear-gradient(90deg, ${painting!.colors.join(', ')})`

/**
 * An ink that covers a line, as `cover` would leave it.
 *
 * @param pixels Those it is painted with, across.
 * @param time Seconds since the slide came, or null on one that does not move.
 */
function inkFill(ink: BackgroundPreset, line: { width: number; height: number }, pixels: number, time: number | null): Fill {
  const width = Math.max(line.width, (line.height * INK_SIZE.width) / INK_SIZE.height)
  const height = (width * INK_SIZE.height) / INK_SIZE.width
  const place = { x: (line.width - width) / 2, y: (line.height - height) / 2 }
  const moving = time === null ? null : paintImage(ink.painting!, INK_SIZE, pixels, true)
  if (!moving) return { image: paintImage(ink.painting!, INK_SIZE, pixels) ?? inkFallback(ink), ...place, width, height }
  const { x, y } = inkRun(ink, time!)
  return { image: moving, x: place.x + x * 2 * width, y: place.y + y * 2 * height, width: 2 * width, height: 2 * height }
}

export const highlightColor = (palette: string[]) => analysePalette(palette).brand[0] ?? DEFAULT_HIGHLIGHT

// ─── Runs ───────────────────────────────────────────────────────────────────

type LineContext = { fontId: FontId; weight: TextWeight; fill: string; /** Stands in for a fill that is not a flat colour. */ solid: string; palette: string[] }

function runLook({ fontId, weight, italic, fill, highlight }: RunStyle, line: LineContext): CSSProperties {
  const look: CSSProperties = {}
  if (fontId) look.fontFamily = fontFamily(fontId)
  // Another family may lack the weight of the line.
  if (fontId || weight) look.fontWeight = fontWeight(fontId ?? line.fontId, weight ?? line.weight)
  if (italic !== undefined) look.fontStyle = italic ? 'italic' : 'normal'

  // A shape would cover letters cut out of the line's gradient, so highlighted
  // words are painted with a colour of their own.
  let ink = fill ?? (highlight && !isFlat(line.fill) ? line.solid : undefined)
  if (highlight) {
    const color = highlight.color ?? highlightColor(line.palette)
    const { background, overhang, radius, textShadow } = highlightLook(highlight.id, color)
    if (!fill && coversText(highlight.id)) ink = readableOver(color, ink ?? line.fill)
    Object.assign(look, {
      background: background ?? undefined,
      padding: `${overhang.y}em ${overhang.x}em`,
      margin: `0 ${-overhang.x}em`,
      borderRadius: radius ? `${radius}em` : undefined,
      textShadow: textShadow ?? undefined,
      // One shape per line when the words wrap.
      boxDecorationBreak: 'clone',
      WebkitBoxDecorationBreak: 'clone',
    } satisfies CSSProperties)
  }
  if (ink) {
    look.color = ink
    look.WebkitTextFillColor = ink
  }
  return look
}

/** Icons follow the weight of the letters around them. */
const ICON_STROKE: Record<TextWeight, number> = { 300: 1.5, 400: 1.75, 500: 2, 700: 2.5 }

function RunView({ run: { text, style }, index, line }: { run: TextRun; index: number; line: LineContext }) {
  if (!style.icon) {
    return (
      <span data-run={index} data-whole={style.highlight && ''} style={runLook(style, line)}>
        {text}
      </span>
    )
  }
  const { icon } = style
  return (
    <span data-run={index} data-icon contentEditable={false} suppressContentEditableWarning style={{ display: 'inline-block', ...runLook(style, line), ...(style.fill || isFlat(line.fill) ? null : { color: line.solid }) }}>
      {icon.kind === 'symbol' ? (
        createElement(textIcon(icon.name), { size: '0.95em', stroke: ICON_STROKE[line.weight], style: { display: 'block', marginBottom: '-0.13em' } })
      ) : (
        <img src={icon.src} alt="" draggable={false} style={{ display: 'block', height: '0.95em', width: 'auto', marginBottom: '-0.13em', borderRadius: '0.16em' }} />
      )}
    </span>
  )
}

// ─── Editing ────────────────────────────────────────────────────────────────

/** Reads the line back from the page after the browser has edited it. */
function readRuns(root: HTMLElement, styles: RunStyle[]): TextRun[] {
  const runs: TextRun[] = []
  const visit = (node: Node, style: RunStyle) => {
    if (node instanceof Text) {
      // Typing next to an icon must not turn the letters into more icons.
      runs.push({ text: node.data.replaceAll(ICON_CHAR, ''), style: wordStyle(style) })
    } else if (node instanceof HTMLElement) {
      const own = node.dataset.run === undefined ? style : (styles[Number(node.dataset.run)] ?? style)
      if (node.dataset.icon !== undefined) runs.push({ text: ICON_CHAR, style: own })
      // The browser leaves one to keep an empty line open; it is not text.
      else if (node.tagName === 'BR') runs.push({ text: node === root.lastChild ? '' : '\n', style })
      else node.childNodes.forEach((child) => visit(child, own))
    }
  }
  root.childNodes.forEach((child) => visit(child, {}))
  return runs
}

/** Characters between the start of the line and a point of the page. */
function offsetOf(root: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange()
  range.selectNodeContents(root)
  range.setEnd(node, offset)
  const before = range.cloneContents()
  return (before.textContent ?? '').length + before.querySelectorAll('[data-icon]').length
}

/** The point of the page a number of characters into the line. */
function pointAt(root: HTMLElement, offset: number): [Node, number] {
  let left = offset
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (node) => (node instanceof Text ? NodeFilter.FILTER_ACCEPT : (node as HTMLElement).dataset?.icon !== undefined ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
  })
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (node instanceof Text) {
      if (left <= node.length) return [node, left]
      left -= node.length
    } else {
      const index = Array.from(node.parentNode!.childNodes).indexOf(node as ChildNode)
      if (left === 0) return [node.parentNode!, index]
      left -= 1
      if (left === 0) return [node.parentNode!, index + 1]
    }
  }
  return [root, root.childNodes.length]
}

function restoreRange(root: HTMLElement, { from, to }: TextRange) {
  const selection = document.getSelection()
  if (!selection) return
  root.focus({ preventScroll: true })
  selection.setBaseAndExtent(...pointAt(root, from), ...pointAt(root, to))
}

/** Puts the caret, or a selection, in a line of the canvas being edited. */
export function focusLine(canvas: HTMLElement | null, range: TextRange) {
  const root = canvas?.querySelector<HTMLElement>(`[data-text-line="${range.id}"]`)
  if (root) restoreRange(root, range)
}

const signatureOf = ({ content, marks }: Pick<TextItem, 'content' | 'marks'>, line: LineContext) => JSON.stringify([content, marks, line])

/**
 * A line that can be typed in. The browser owns the words while they are being
 * typed, and it moves and removes nodes as it pleases. So React keeps its own
 * hidden copy, and it is put on the page only when the words change from
 * somewhere else, such as a colour from the panel or an undo.
 */
function EditableLine({ item, line, style, handlers }: { item: TextItem; line: LineContext; style: CSSProperties; handlers: TextHandlers }) {
  const source = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const signature = signatureOf(item, line)
  /** What the page shows: `signature` follows the typing, `item` does not. */
  const [built, setBuilt] = useState({ version: 0, signature, item, line })
  if (signature !== built.signature) setBuilt({ version: built.version + 1, signature, item, line })

  const runs = textRuns(built.item)
  const { onTextRange, range } = handlers

  useLayoutEffect(() => {
    const root = page.current!
    root.replaceChildren(...Array.from(source.current!.childNodes, (node) => node.cloneNode(true)))
    if (document.activeElement === root && range.current?.id === item.id) restoreRange(root, range.current)
  }, [built.version, item.id, range])

  useEffect(() => {
    const onSelectionChange = () => {
      const root = page.current
      const selection = document.getSelection()
      if (!root || !selection?.anchorNode || !selection.focusNode || document.activeElement !== root) return
      if (!root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return
      const ends = [offsetOf(root, selection.anchorNode, selection.anchorOffset), offsetOf(root, selection.focusNode, selection.focusOffset)]
      onTextRange({ id: item.id, from: Math.min(...ends), to: Math.max(...ends) })
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [item.id, onTextRange])

  return (
    <>
      <div ref={source} hidden>
        {runs.map((run, i) => (
          <RunView key={i} run={run} index={i} line={built.line} />
        ))}
      </div>
      <div
        ref={page}
        data-keep-popover
        data-text-line={item.id}
        role="textbox"
        aria-label="Texto de la diapositiva"
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        spellCheck={false}
        className={`pointer-events-auto cursor-text select-text rounded-[0.12em] ${handlers.selectedTextId === item.id ? 'outline-none' : 'outline-offset-4 outline-white/60 hover:outline hover:outline-1'}`}
        style={{ ...style, minWidth: '0.5em' }}
        onPointerDown={(e) => e.stopPropagation()}
        onFocus={() => handlers.onTextSelect(item.id)}
        onClick={() => handlers.onTextSelect(item.id)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur()
        }}
        onInput={(e) => {
          const change = fromRuns(
            readRuns(
              e.currentTarget,
              runs.map((run) => run.style),
            ),
          )
          // The page already shows it: nothing to build again.
          setBuilt((b) => ({ ...b, signature: signatureOf(change, line) }))
          handlers.onTextChange(item.id, change)
        }}
      />
    </>
  )
}

// ─── Lines ──────────────────────────────────────────────────────────────────

/** Bevel of the inks: light on the upper edges, shade on the lower ones. */
function ReliefFilter({ id, em, depth }: { id: string; em: number; depth: number }) {
  const d = depth / 100
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <filter id={id} x="-10%" y="-25%" width="120%" height="150%" colorInterpolationFilters="sRGB">
        <feOffset in="SourceAlpha" dy={-0.05 * em * d} result="up" />
        <feGaussianBlur in="up" stdDeviation={0.028 * em} result="upSoft" />
        <feComposite in="SourceAlpha" in2="upSoft" operator="out" result="under" />
        <feFlood floodColor="#000000" floodOpacity={0.55 * d} />
        <feComposite in2="under" operator="in" result="shade" />

        <feGaussianBlur in="SourceAlpha" stdDeviation={0.05 * em} result="wide" />
        <feComposite in="SourceAlpha" in2="wide" operator="out" result="edge" />
        <feFlood floodColor="#ffffff" floodOpacity={0.75 * d} />
        <feComposite in2="edge" operator="in" result="glow" />

        <feOffset in="SourceAlpha" dy={0.018 * em} result="down" />
        <feGaussianBlur in="down" stdDeviation={0.008 * em} result="downSoft" />
        <feComposite in="SourceAlpha" in2="downSoft" operator="out" result="over" />
        <feFlood floodColor="#ffffff" floodOpacity={d} />
        <feComposite in2="over" operator="in" result="light" />

        <feGaussianBlur in="SourceAlpha" stdDeviation={0.05 * em} result="cast" />
        <feOffset in="cast" dy={0.05 * em} result="castDown" />
        <feFlood floodColor="#000000" floodOpacity={0.4 * d} />
        <feComposite in2="castDown" operator="in" result="shadow" />

        <feMerge>
          <feMergeNode in="shadow" />
          <feMergeNode in="SourceGraphic" />
          <feMergeNode in="shade" />
          <feMergeNode in="glow" />
          <feMergeNode in="light" />
        </feMerge>
      </filter>
    </svg>
  )
}

/** Colour that sums up a fill made of several. */
function solidOf(fill: string, palette: string[]): string {
  if (isFlat(fill)) return fill
  if (isInk(fill)) return averageColor(magicInksFor(palette).find((ink) => ink.id === fill) ?? magicInksFor(palette)[0])
  return /#[0-9a-f]{6}/i.exec(fill)?.[0] ?? '#ffffff'
}

type Moving = { pose: TextPose; /** Null until it is measured. */ cut: Cut | null; before: ReturnType<typeof countPieces>[number]; total: ReturnType<typeof countPieces>[number] }

const NO_PICTURE: CSSProperties = { backgroundImage: undefined, WebkitBackgroundClip: undefined, backgroundClip: undefined }

/** Room around the letters of a piece for the ends that stick out of their box, in px of their height. */
const OVERHANG = 0.35

/** Some characters of a line, drawn over where they are. */
function PieceView({ fragment: { run: index, text, x, y, height }, run, line, fill }: { fragment: Fragment; run: TextRun; line: LineContext; fill: Fill | null }) {
  if (!run) return null
  if (run.style.icon) {
    return (
      <span className="absolute left-0 top-0 flex items-start">
        <RunView run={run} index={index} line={line} />
      </span>
    )
  }
  const letters = <RunView run={{ ...run, text }} index={index} line={line} />
  // As tall as the letters themselves, and in their font, a line has them exactly where they were.
  const { fontId } = run.style
  const place: CSSProperties = { position: 'absolute', left: 0, top: 0, lineHeight: `${height}px`, fontFamily: fontId && fontFamily(fontId) }
  if (!fill) return <span style={place}>{letters}</span>

  // Each piece shows its own part of the picture behind the whole line.
  const pad = height * OVERHANG
  return (
    <span
      style={{
        ...place,
        padding: pad,
        margin: -pad,
        backgroundImage: fill.image,
        backgroundSize: `${fill.width}px ${fill.height}px`,
        backgroundPosition: `${fill.x - x + pad}px ${fill.y - y + pad}px`,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
      }}
    >
      {letters}
    </span>
  )
}

export function TextLine({
  item,
  fontSize,
  textAlign,
  palette,
  paintWidth,
  moving,
  time = null,
  size,
  handlers,
}: {
  item: TextItem
  fontSize: number
  textAlign: TextAlign
  palette: string[]
  /** Pixels an ink is painted with. */
  paintWidth: number
  /** What its pieces are doing, once they have been measured. */
  moving?: Moving
  /** Seconds since the slide came, on one that moves. */
  time?: number | null
  /** How large it is, once it has been measured. */
  size?: { width: number; height: number }
  handlers?: TextHandlers
}) {
  const filterId = `relief${useId().replace(/\W/g, '')}`
  const solid = solidOf(item.fill, palette)
  const line = useMemo<LineContext>(() => ({ fontId: item.fontId, weight: item.weight, fill: item.fill, solid, palette }), [item.fontId, item.weight, item.fill, solid, palette])

  const ink = isInk(item.fill) ? (magicInksFor(palette).find((i) => i.id === item.fill) ?? magicInksFor(palette)[0]) : null
  const known = moving?.cut ?? size
  const fill = known && (ink ? inkFill(ink, known, paintWidth, time) : isGradient(item.fill) ? { image: item.fill, x: 0, y: 0, width: known.width, height: known.height } : null)
  const picture = ink ? (fill?.image ?? paintImage(ink.painting!, INK_SIZE, paintWidth) ?? inkFallback(ink)) : isGradient(item.fill) ? item.fill : null
  const relief = ink !== null && item.depth > 0
  const style: CSSProperties = {
    fontFamily: fontFamily(item.fontId),
    fontSize,
    fontWeight: fontWeight(item.fontId, item.weight),
    fontStyle: item.italic ? 'italic' : 'normal',
    textTransform: item.uppercase ? 'uppercase' : 'none',
    lineHeight: lineHeightOf(item),
    letterSpacing: `${trackingOf(item)}em`,
    textAlign,
    opacity: item.opacity / 100,
    whiteSpace: 'pre-wrap',
    maxWidth: picture ? 'calc(100% + 0.16em)' : '100%',
    overflowWrap: 'break-word',
    // Letter widths that scale exactly: the same slide is drawn at many sizes
    // (stage, thumbnails, export) and must break its lines in the same place.
    textRendering: 'geometricPrecision',
    ...(picture
      ? {
          backgroundImage: picture,
          backgroundSize: fill ? `${fill.width}px ${fill.height}px` : 'cover',
          backgroundPosition: fill ? `${fill.x}px ${fill.y}px` : 'center',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
          WebkitTextFillColor: 'transparent',
          caretColor: '#ffffff',
          // Descenders and slanted ends need the picture to reach past the box.
          padding: '0.1em 0.08em 0.16em',
          margin: '-0.1em -0.08em -0.16em',
        }
      : { color: item.fill }),
    ...(relief ? { filter: `url(#${filterId})` } : null),
  }

  const runs = textRuns(item)
  return (
    <>
      {relief && <ReliefFilter id={filterId} em={fontSize} depth={item.depth} />}
      {moving ? (
        // The line keeps its place, unseen, and its pieces are drawn over it.
        <div data-text-line style={{ ...style, ...(picture ? NO_PICTURE : null), position: 'relative' }} className={handlers && 'pointer-events-auto cursor-text'} onPointerDown={handlers && ((e) => e.stopPropagation())} onClick={handlers && (() => handlers.onTextSelect(item.id, true))}>
          <span data-words className="invisible">
            {runs.map((run, i) => (
              <RunView key={i} run={run} index={i} line={line} />
            ))}
          </span>
          {moving.cut && (
            <span aria-hidden className="absolute inset-0 whitespace-pre">
              <Pieces
                cut={moving.cut}
                pose={moving.pose}
                before={moving.before}
                total={moving.total}
                draw={(fragment) => <PieceView fragment={fragment} run={runs[fragment.run]} line={line} fill={fill ?? null} />}
              />
            </span>
          )}
        </div>
      ) : handlers ? (
        <EditableLine item={item} line={line} style={style} handlers={handlers} />
      ) : (
        <div data-text-line style={style}>
          {runs.map((run, i) => (
            <RunView key={i} run={run} index={i} line={line} />
          ))}
        </div>
      )}
    </>
  )
}

const NO_PIECES = { block: 1, line: 0, word: 0, letter: 0 }

export const TextBlock = memo(function TextBlock({
  state,
  width,
  palette,
  paintWidth,
  handlers,
  ghost = false,
  follows = false,
  pose = null,
  time = null,
}: {
  state: MockupState
  width: number
  palette: string[]
  paintWidth: number
  handlers?: TextHandlers
  /** Takes its place without being seen. */
  ghost?: boolean
  /** Goes after a mockup that has been moved, as far as the canvas says. */
  follows?: boolean
  /** What its pieces are doing; null while it is still. */
  pose?: TextPose | null
  /** Seconds since the slide came, on one that moves: inks run over the letters. */
  time?: number | null
}) {
  const { block: ref, cuts } = useCuts(pose ? 'pieces' : time === null ? null : 'size', state, width)
  const position = textSide(state)
  const side = position === 'left' || position === 'right'
  const alignment = { left: 'flex-start', center: 'center', right: 'flex-end' }[state.textAlign]
  const maxWidth = side ? TEXT_MAX_WIDTH.side : TEXT_MAX_WIDTH.stacked
  const height = (width * state.height) / state.width
  const reference = textReferenceWidth(width, height)

  const counts = cuts && countPieces(cuts)
  const sizeOf = (item: TextItem) => (item.size / 100) * reference * (state.textSize / 50)
  const largest = Math.max(...state.texts.map(sizeOf))
  const look = pose?.units.includes('block') ? pose.look('block', 0, 1) : PLAIN
  const whole = look === PLAIN ? undefined : pieceStyle(look, 'px', largest)
  /** Around it while it is uncovered, for what sticks out of its box to be masked too. */
  const room = look.wipe === 1 ? 0 : WIPE_ROOM * largest

  const onOverflow = handlers?.onTextOverflow
  useEffect(() => {
    const block = ref.current
    if (!block || !onOverflow) return
    const { offsetLeft: left, offsetTop: top, scrollWidth, scrollHeight } = block
    const slack = 0.02 * width - room
    onOverflow(left < slack || top < slack || left + scrollWidth > width - slack || top + scrollHeight > height - slack)
  })

  return (
    <div
      ref={ref}
      data-text-block
      aria-hidden={ghost || undefined}
      className="relative flex flex-col shrink-0"
      style={{
        visibility: ghost ? 'hidden' : undefined,
        ...whole,
        ...(room ? { boxSizing: 'content-box', padding: room, margin: -room, ...wipeOf(look, `${room}px`, `(100% - ${2 * room}px)`) } : null),
        transform: [follows ? `translate${side ? 'X' : 'Y'}(var(--text-shift, 0px))` : null, whole?.transform].filter(Boolean).join(' ') || undefined,
        zIndex: 10,
        gap: (state.textGap / 1000) * width,
        width: state.textWidth === null ? 'max-content' : (state.textWidth / 100) * width,
        maxWidth: state.textWidth === null ? (maxWidth / 100) * width : undefined,
        alignItems: state.textWidth === null ? alignment : 'stretch',
        // On the cross axis the block goes where its alignment says.
        alignSelf: side ? { start: 'flex-start', center: 'center', end: 'flex-end' }[state.textVerticalAlign] : alignment,
      }}
    >
      {state.texts.map((item, i) => (
        <TextLine
          key={item.id}
          item={item}
          palette={palette}
          paintWidth={paintWidth}
          textAlign={state.textAlign}
          fontSize={sizeOf(item)}
          moving={pose ? { pose, cut: cuts?.[i] ?? null, before: counts?.[i] ?? NO_PIECES, total: counts?.at(-1) ?? NO_PIECES } : undefined}
          time={time}
          size={cuts?.[i]}
          handlers={handlers}
        />
      ))}
    </div>
  )
})
