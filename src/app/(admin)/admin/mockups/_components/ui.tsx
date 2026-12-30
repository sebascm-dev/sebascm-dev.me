'use client'

// Building blocks of the studio. They only know about looks and gestures;
// what they change is the business of the panels.

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useId, useRef, useState, type ComponentProps, type ComponentType, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, MotionConfig, motion, useIsPresent } from 'framer-motion'
import { IconArrowsShuffle, IconChevronDown, IconEye, IconEyeOff, IconPlus, IconTrash, IconVolume, IconVolumeOff, IconX } from '@tabler/icons-react'
import type { Point } from '@/lib/mockup'
import { IconSettings } from './icons'
import { useColumns } from './columns'
import css from './studio.module.css'
import { EASE, SPRING, popover } from './motion'

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

/** Element popovers are portalled into, so they inherit the studio's fonts and tokens. */
export const PortalContext = createContext<HTMLElement | null>(null)

/** White ring, set apart from the element, that marks the selected option. */
export const RING = 'shadow-[0_0_0_2px_var(--panel),0_0_0_3px_#f0f0f0]'

// ─── Buttons ────────────────────────────────────────────────────────────────

type ButtonProps = ComponentProps<'button'> & { active?: boolean }

/** Round 32 px button, always inside a `Pill`. The label doubles as tooltip. */
export function IconButton({ active, className, title, ...props }: ButtonProps & { title: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={cx(
        'h-8 min-w-8 px-2 grid place-items-center rounded-[6px] text-[var(--ink)] transition-colors hover:bg-[var(--over)] active:scale-95 disabled:opacity-30 disabled:hover:bg-transparent',
        active && 'bg-[var(--over)]',
        className,
      )}
      {...props}
    />
  )
}

/** Recessed capsule that groups header buttons. */
export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(css.edge, 'h-9 p-0.5 flex items-center rounded-[8px] bg-[var(--control)]', className)}>{children}</div>
}

/** Full-width recessed button of the panels. */
export function WideButton({ active, className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={cx('w-full h-8 px-3 flex items-center justify-center gap-1.5 rounded-[6px] text-[14px] transition-colors hover:bg-[var(--over)] active:scale-[0.98] disabled:opacity-40', active ? 'bg-[var(--over)]' : 'bg-[var(--control)]', className)}
      {...props}
    />
  )
}

/** What a `bare` popover has in it when it is a small menu. */
export const Menu = ({ title, children }: { title?: string; children: ReactNode }) => (
  <div className="p-1.5">
    {title && <h2 className="px-2 pt-2 pb-[3px] truncate text-[14px] leading-[18px] font-medium">{title}</h2>}
    {children}
  </div>
)

type MenuItemProps = Omit<ComponentProps<'button'>, 'className' | 'children'> & { icon: ComponentType<{ size?: number; className?: string }>; label: string; danger?: boolean }

const menuItem = (danger = false) => cx('rounded-[8px] hover:bg-[var(--active)] disabled:opacity-40 disabled:hover:bg-transparent', danger && 'text-[#ff4444]')

/** @param note What there is to know about it, under its name. */
export const MenuItem = ({ icon: Icon, label, note, danger, ...props }: MenuItemProps & { note?: string }) => (
  <button type="button" className={cx(menuItem(danger), 'w-full px-2.5 py-2 flex items-center gap-2 text-left text-[15px] leading-5 font-medium')} {...props}>
    <Icon size={20} className="shrink-0" />
    <span className="min-w-0">
      {label}
      {note && <span className="mt-1 block text-[11px] leading-[14px] font-normal text-[var(--ink-2)]">{note}</span>}
    </span>
  </button>
)

/** Those done most often, side by side. */
export const MenuTiles = ({ children }: { children: ReactNode }) => <div className="flex gap-[3px]">{children}</div>
export const MenuTile = ({ icon: Icon, label, danger, ...props }: MenuItemProps) => (
  <button type="button" className={cx(menuItem(danger), 'h-[60px] min-w-0 flex-1 flex flex-col items-center justify-center gap-1 text-[12.5px] leading-5')} {...props}>
    <Icon size={20} />
    {label}
  </button>
)

/** What a column says, in the middle of it, while it has nothing to set, and the way to have something. */
export function Vacant({ icon, color, title, hint, action = 'Añadir', onAdd }: { icon: ReactNode; color: string; title: string; hint: string; action?: string; onAdd: () => void }) {
  return (
    <div className="absolute inset-x-[10px] top-1/2 -translate-y-1/2 grid justify-items-center text-center max-[980px]:static max-[980px]:h-72 max-[980px]:translate-y-0 max-[980px]:place-content-center">
      <span aria-hidden className="h-9 grid place-items-center" style={{ color }}>
        {icon}
      </span>
      <div className="p-3 grid gap-1">
        <h2 className="text-[17px] leading-6">{title}</h2>
        <p className="text-[12.5px] leading-5 font-normal text-[var(--ink-2)]">{hint}</p>
      </div>
      <button type="button" onClick={onAdd} className="h-8 pl-2.5 pr-3.5 flex items-center gap-1 rounded-[6px] text-[14px] text-white transition hover:brightness-110 active:scale-[0.97]" style={{ background: color }}>
        <IconPlus size={18} />
        {action}
      </button>
    </div>
  )
}

/** What takes something out of the way without losing it, and what brings it back, for what is seen and for what is heard. */
export const hiding = (hidden: boolean, sound = false) => (sound ? (hidden ? { label: 'Activar', icon: IconVolume } : { label: 'Silenciar', icon: IconVolumeOff }) : hidden ? { label: 'Mostrar', icon: IconEye } : { label: 'Ocultar', icon: IconEyeOff })

/** Hide and delete, at the foot of the settings of something. */
export function HideDelete({ hidden = false, sound = false, onHide, onDelete }: { /** It is out of the way, and the first button brings it back. */ hidden?: boolean; /** It is heard, and not seen. */ sound?: boolean; onHide: () => void; onDelete: () => void }) {
  const base = 'h-8 flex items-center justify-center gap-1.5 rounded-[6px] bg-[var(--control)] text-[14px] transition-colors active:scale-[0.97]'
  const { label, icon: Icon } = hiding(hidden, sound)
  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={onHide} className={cx(base, 'hover:bg-[var(--over)]')}>
        <Icon size={16} />
        {label}
      </button>
      <button type="button" onClick={onDelete} className={cx(base, 'text-[#ff4444] hover:bg-[#ff4444] hover:text-white')}>
        <IconTrash size={16} />
        Eliminar
      </button>
    </div>
  )
}

/** Settings of something that is not on the canvas: in sight, but out of reach until it is shown again. */
export function Veiled({ on, title, onShow, children }: { on: boolean; title: string; onShow: () => void; children: ReactNode }) {
  if (!on) return children
  return (
    <div className="relative">
      <div inert className="opacity-25 blur-[3px] pointer-events-none select-none">
        {children}
      </div>
      <div className="absolute inset-0">
        <div className="sticky top-[28vh] grid justify-items-center gap-1 text-center">
          <IconEyeOff size={26} className="mb-1 text-[var(--ink-2)]" />
          <p className="text-[14px]">{title}</p>
          <p className="max-w-40 text-[12px] leading-4 text-[var(--ink-2)]">Muéstralo de nuevo para cambiarlo.</p>
          <button type="button" onClick={onShow} className="mt-3 h-8 px-4 rounded-[6px] bg-[#f0f0f0] text-[13px] text-black hover:bg-white">
            Mostrar
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Structure ──────────────────────────────────────────────────────────────

/** @param strong Brings the title forward and its content closer, for a list that stands on its own. */
export function Section({ title, action, strong = false, children }: { title?: ReactNode; action?: ReactNode; strong?: boolean; children: ReactNode }) {
  return (
    <section>
      {title && (
        <div className={cx('flex items-center justify-between', strong ? 'h-[18px] mb-1.5' : 'h-5 mb-2')}>
          <h3 className={cx('text-[14px] font-medium', strong ? 'text-[var(--ink)]' : 'text-[var(--ink-2)]')}>{title}</h3>
          {action}
        </div>
      )}
      <div className="grid grid-cols-1 gap-2">{children}</div>
    </section>
  )
}

export const Divider = () => <div className="h-px bg-[var(--ds-line-soft)]" />
/** The one between the rows of a menu. */
export const MenuDivider = () => <div className="mx-2 my-[3px] h-px bg-[rgba(240,240,240,0.1)]" />

/** Option tile: a picture and its name, ringed when chosen. */
export function Tile({
  label,
  active,
  onClick,
  children,
  className,
  height = 46,
  title,
  disabled,
}: {
  label?: string
  active?: boolean
  onClick: () => void
  children?: ReactNode
  className?: string
  height?: number
  title?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      title={title ?? label}
      aria-label={title ?? label}
      className="group block w-full min-w-0 text-center rounded-[8px] disabled:opacity-40 disabled:pointer-events-none"
    >
      <span
        data-anchor
        className={cx('relative block w-full overflow-hidden rounded-[8px] bg-[var(--control)] transition-[box-shadow,filter] duration-150 group-hover:brightness-125 group-active:scale-[0.97]', active && RING, className)}
        style={{ height }}
      >
        {children}
      </span>
      {label && <span className={cx('mt-1.5 -mx-1 line-clamp-2 text-[11px] leading-[14px]', active ? 'text-[var(--ink)]' : 'text-[var(--ink-2)]')}>{label}</span>}
    </button>
  )
}

/**
 * Large option of the Slide tab, 96 × 40: its icon while it is off, and a
 * picture of what it does with its name once it is on.
 */
export function EffectTile({ label, icon, current, onClick, buttonRef, children }: { label: string; icon: ReactNode; /** Name of what is on, or null. */ current: string | null; onClick: () => void; buttonRef?: RefObject<HTMLButtonElement | null>; children: ReactNode }) {
  return (
    <button ref={buttonRef} type="button" onClick={onClick} aria-haspopup="dialog" aria-label={current ? `${label}: ${current}` : label} className="group text-center rounded-[8px]">
      <span data-anchor className="relative block h-10 overflow-hidden rounded-[8px] bg-[var(--control)] transition group-hover:brightness-125 group-active:scale-[0.97]">
        {current === null ? (
          <span className="absolute inset-0 grid place-items-center text-[var(--ink-2)]">{icon}</span>
        ) : (
          <>
            {children}
            <span className="absolute inset-0 px-2 flex items-center justify-center bg-black/30 text-[14px] font-semibold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.75)]">
              <span className="truncate">{current}</span>
            </span>
          </>
        )}
      </span>
      <span className="mt-1.5 block text-[11px] leading-[14px] text-[var(--ink-2)]">{label}</span>
    </button>
  )
}

type SwatchProps<T> = {
  options: T[]
  /** Id of the chosen option. */
  value: string | null
  /** CSS background that shows an option. */
  picture: (option: T) => string
  /** `again` tells that the option was already the chosen one. */
  onPick: (option: T, again: boolean) => void
}

/**
 * A few options and a tile that fans out the rest.
 *
 * @param lead Takes the first place, for whatever is not one of the options.
 * @param versions Picking the chosen one again asks for another version of it.
 */
export function SwatchGrid<T extends { id: string; label: string }>({
  label,
  options,
  value,
  picture,
  onPick,
  open,
  onToggle,
  lead,
  versions = false,
  round = false,
  columns = round ? 5 : 4,
  rows = 1,
  height = round ? 34 : 36,
}: SwatchProps<T> & { label: string; open: boolean; onToggle: () => void; lead?: ReactNode; versions?: boolean; /** Discs, for the paints of a text. */ round?: boolean; columns?: number; /** Rows in sight while folded. */ rows?: number; height?: number }) {
  const seats = columns * rows - (lead ? 2 : 1)
  const chosen = options.findIndex((o) => o.id === value)
  // The chosen option is always in sight, even when it is not one of the first.
  const folded = options.length <= seats + 1 ? options : chosen >= seats ? [...options.slice(0, seats - 1), options[chosen]] : options.slice(0, seats)
  const hidden = options.filter((o) => !folded.includes(o))
  const shape = round ? 'rounded-full' : 'rounded-[8px]'
  return (
    <div className={cx('grid', round ? 'gap-x-[7.5px] gap-y-2' : 'gap-[7px]')} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridAutoRows: height }}>
      {lead}
      {(open ? options : folded).map((option) => {
        const active = option.id === value
        const name = active && versions ? `${option.label}: otra versión` : option.label
        return (
          <button
            key={option.id}
            type="button"
            title={name}
            aria-label={name}
            aria-pressed={active}
            onClick={() => onPick(option, active)}
            className={cx('relative transition-transform hover:scale-[1.06] active:scale-95', shape, active ? RING : 'shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]')}
            style={{ background: picture(option) }}
          >
            {active && versions && (
              <span className="absolute inset-0 grid place-items-center text-white">
                <IconArrowsShuffle size={15} className="drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]" />
              </span>
            )}
          </button>
        )
      })}
      {hidden.length > 0 && (
        <button
          type="button"
          aria-expanded={open}
          title={open ? 'Ver menos' : `Ver los ${options.length}`}
          aria-label={open ? `${label}: ver menos` : `${label}: ver los ${options.length}`}
          onClick={onToggle}
          className={cx('relative grid place-items-center', shape, open ? 'bg-[var(--over)] hover:bg-[var(--active)]' : round ? 'overflow-hidden hover:brightness-125' : css.deck)}
        >
          {!open && round && <span className="absolute inset-0 brightness-[0.6]" style={{ background: picture(hidden[0]) }} />}
          {!open && !round && [hidden[1] ?? hidden[0], hidden[0]].map((option, i) => <span key={i} style={{ background: picture(option) }} />)}
          <IconChevronDown size={15} className={cx('relative transition-transform drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]', open && 'rotate-180')} />
        </button>
      )}
    </div>
  )
}

// ─── Inputs ─────────────────────────────────────────────────────────────────

/**
 * Slider drawn as a filled bar with its name and value inside. Double click
 * goes back to `reset`.
 */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = (v) => String(Math.round(v)),
  reset,
  variant = 'fill',
  disabled = false,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
  format?: (value: number) => string
  reset?: number
  variant?: 'fill' | 'knob'
  disabled?: boolean
}) {
  const ratio = Math.min(1, Math.max(0, (value - min) / (max - min)))
  return (
    <div className={cx(css.slider, 'relative h-[34px] rounded-[8px] bg-[var(--control)] p-[3px] overflow-hidden transition-opacity', disabled && 'opacity-35 pointer-events-none')} onDoubleClick={reset === undefined ? undefined : () => onChange(reset)}>
      <div className="relative h-7 rounded-[6px] overflow-hidden">
        {variant === 'fill' && <div className="absolute inset-y-0 left-0 rounded-[6px] bg-[var(--active)]" style={{ width: `calc(8px + ${ratio} * (100% - 8px))` }} />}
        <div
          className={cx('absolute top-1/2 -translate-y-1/2 rounded-full bg-[#777]', variant === 'fill' ? 'h-3 w-0.5' : 'h-[22px] w-1 bg-[#9a9a9a]')}
          style={{ left: `calc(3px + ${ratio} * (100% - 8px))` }}
        />
        <div className="absolute inset-0 px-3 flex items-center justify-between text-[11px] font-normal text-[var(--ink-2)] pointer-events-none">
          <span>{label}</span>
          <span className="tabular-nums">{format(value)}</span>
        </div>
      </div>
      <input type="range" className={css.range} min={min} max={max} step={step} value={value} disabled={disabled} aria-label={label} aria-valuetext={format(value)} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  )
}

/**
 * Goes around what the style sheet makes larger. Framer Motion measures on
 * screen and moves in px of what it moves, which there are not the same.
 */
export function Enlarged({ children }: { children: ReactNode }) {
  const { scale } = useColumns()
  const laidOut = useCallback(({ x, y }: Point) => ({ x: x / scale, y: y / scale }), [scale])
  return <MotionConfig transformPagePoint={laidOut}>{children}</MotionConfig>
}

/** Switch between a few options, with a pill that slides under the chosen one. */
export function Segmented<T extends string | number | null>({
  options,
  value,
  onChange,
  label,
  className,
  round = false,
  raised = false,
  bright = false,
  height = round ? 32 : 28,
}: {
  options: { id: T; label: ReactNode; title?: string }[]
  value: T
  onChange: (id: T) => void
  label: string
  className?: string
  height?: number
  round?: boolean
  /** To be seen on a window that is as dark as itself. */
  raised?: boolean
  /** What is not chosen reads as well as what is. */
  bright?: boolean
}) {
  const id = useId()
  return (
    <div role="radiogroup" aria-label={label} className={cx('flex', raised ? 'bg-white/[0.06]' : 'bg-[var(--control)]', round ? 'p-0.5 rounded-[8px]' : 'p-[3px] rounded-[8px]', className)}>
      {options.map((option) => {
        const active = option.id === value
        return (
          <button
            key={String(option.id)}
            type="button"
            role="radio"
            aria-checked={active}
            title={option.title}
            aria-label={option.title}
            onClick={() => onChange(option.id)}
            className={cx('relative flex-1 min-w-0 grid place-items-center transition-colors', round ? 'rounded-[6px] text-[14px]' : 'rounded-[6px] text-[12px]', active || bright ? 'text-[var(--ink)]' : 'text-[var(--ink-3)] hover:text-[var(--ink-2)]')}
            style={{ height }}
          >
            {active && <motion.span layoutId={id} transition={SPRING} className={cx('absolute inset-0', round ? 'rounded-[6px] bg-[var(--over)]' : 'rounded-[6px] bg-[var(--active)]')} />}
            <span className="relative">{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** @param bare Only the switch itself, for a title bar. */
export function Toggle({ label, checked, onChange, bare = false }: { label: string; checked: boolean; onChange: (checked: boolean) => void; bare?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cx('rounded-[8px]', !bare && 'w-full h-[34px] px-3 flex items-center justify-between bg-[var(--control)] text-[12px] text-[var(--ink-2)]')}>
      {!bare && label}
      <span className={cx('relative block w-8 h-[18px] rounded-full transition-colors', checked ? 'bg-[#f0f0f0]' : 'bg-[#333]')}>
        <span className={cx('absolute top-0.5 size-3.5 rounded-full transition-[left,background-color]', checked ? 'left-4 bg-[var(--control)]' : 'left-0.5 bg-[#999]')} />
      </span>
    </button>
  )
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  // The draft lets a half-typed code stay on screen without reaching the canvas.
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div className="h-[34px] pl-1.5 pr-3 flex items-center gap-2 rounded-[8px] bg-[var(--control)]">
      <label className="relative size-6 shrink-0 rounded-[8px] overflow-hidden shadow-[inset_0_0_0_1px_rgba(255,255,255,0.15)]" style={{ background: value }}>
        <span className="sr-only">{label}</span>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute -inset-2 opacity-0 cursor-pointer" />
      </label>
      <input
        aria-label={`${label}, código`}
        value={draft ?? value}
        onChange={(e) => {
          const next = e.target.value
          setDraft(next)
          if (/^#[0-9a-f]{6}$/i.test(next)) onChange(next.toLowerCase())
        }}
        onBlur={() => setDraft(null)}
        className="w-full min-w-0 bg-transparent text-[12px] uppercase tabular-nums outline-none select-text"
      />
    </div>
  )
}

/** What a device can show, and what can be heard. */
export const SCREEN_FILES = 'image/*,video/mp4,video/webm,video/quicktime,.mov,.m4v'
export const SOUND_FILES = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.weba'

/** File input behind any element; `open` shows the system dialog. */
export function useFilesPicker(onPick: (files: File[]) => void, { multiple = true, accept = 'image/*' } = {}) {
  const ref = useRef<HTMLInputElement>(null)
  const input = (
    <input
      ref={ref}
      type="file"
      accept={accept}
      multiple={multiple}
      className="hidden"
      onChange={(e) => {
        const files = Array.from(e.target.files ?? [])
        // Cleared so picking the same file twice in a row still fires.
        e.target.value = ''
        if (files.length > 0) onPick(files)
      }}
    />
  )
  const open = useCallback(() => ref.current?.click(), [])
  return { input, open }
}

/** The same, for a single file. */
export const useFilePicker = (onPick: (file: File) => void) => useFilesPicker(([file]) => onPick(file), { multiple: false })

// ─── Pads ───────────────────────────────────────────────────────────────────

/** What is dragged over a pad: a disc of glass that lets the picture be seen, or a solid one. */
const KNOBS = {
  glass: { size: 29, look: 'bg-white/60 shadow-[0_1px_8px_rgba(0,0,0,0.28)]' },
  solid: { size: 34, look: 'bg-[#d4d4d4] shadow-[0_2px_6px_rgba(0,0,0,0.5)] group-active/pad:shadow-[0_0_0_2px_#0e0e0e,0_0_0_4px_var(--mockup)]' },
}

/**
 * Square of positions dragged with the pointer or moved with the arrows. The
 * handle goes where the pad is pressed; taken by itself, it does not jump.
 *
 * While the pointer is over it, the pad publishes where as `--pointer-x` and
 * `--pointer-y`, for its children to follow it.
 */
export function Pad({
  x,
  y,
  onMove,
  label,
  hint,
  knob = 'glass',
  className,
  style,
  children,
  onReset,
  resetIcon,
  resetLabel = 'Centrar',
  moved = Math.abs(x - 0.5) > 0.001 || Math.abs(y - 0.5) > 0.001,
}: {
  /** Handle position, 0-1 on each axis from the top-left corner. */
  x: number
  y: number
  onMove: (x: number, y: number) => void
  label: string
  /** What to do with it, told over it while the pointer is there. */
  hint?: string
  knob?: keyof typeof KNOBS
  className?: string
  style?: CSSProperties
  children?: ReactNode
  /** Back to its place, with a double click, Enter or its own button. */
  onReset?: () => void
  resetIcon?: ReactNode
  resetLabel?: string
  /** Whether it has left its place, the middle by default: only then is there a button. */
  moved?: boolean
}) {
  const { size, look } = KNOBS[knob]
  /** From the middle of the handle to where it was taken. */
  const grip = useRef({ x: 0, y: 0 })
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  const pointed = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height }
  }
  const move = (at: { x: number; y: number }) => onMove(clamp(at.x - grip.current.x), clamp(at.y - grip.current.y))
  return (
    <div
      role="application"
      aria-label={`${label}. Usa las flechas para moverlo.`}
      tabIndex={0}
      className={cx('group/pad relative overflow-hidden touch-none cursor-grab active:cursor-grabbing bg-[var(--control)]', className)}
      style={style}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        const at = pointed(e)
        const { offsetWidth: width, offsetHeight: height } = e.currentTarget
        const held = Math.hypot((at.x - x) * width, (at.y - y) * height) <= size / 2
        grip.current = held ? { x: at.x - x, y: at.y - y } : { x: 0, y: 0 }
        if (!held) move(at)
      }}
      onPointerMove={(e) => {
        const at = pointed(e)
        if (e.currentTarget.hasPointerCapture(e.pointerId)) return move(at)
        e.currentTarget.style.setProperty('--pointer-x', `${at.x * e.currentTarget.offsetWidth}px`)
        e.currentTarget.style.setProperty('--pointer-y', `${at.y * e.currentTarget.offsetHeight}px`)
      }}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && onReset) return onReset()
        const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
        if (!step) return
        e.preventDefault()
        e.stopPropagation()
        onMove(clamp(x + step[0] * 0.02), clamp(y + step[1] * 0.02))
      }}
    >
      {children}
      <span
        className={cx('absolute rounded-full pointer-events-none -translate-1/2', look)}
        // Exactly where it points at, and never cut by the edge.
        style={{ width: size, height: size, left: `clamp(${size / 2}px, ${clamp(x) * 100}%, 100% - ${size / 2}px)`, top: `clamp(${size / 2}px, ${clamp(y) * 100}%, 100% - ${size / 2}px)` }}
      />
      {hint && (
        <span className="absolute inset-x-0 bottom-2 flex justify-center pointer-events-none opacity-0 transition-opacity group-hover/pad:opacity-100 group-active/pad:opacity-0">
          <span className="rounded-[7px] bg-black/55 px-2 py-[3px] text-[11px] leading-[14px] text-white/85">{hint}</span>
        </span>
      )}
      {resetIcon && moved && (
        <button
          type="button"
          title={`${resetLabel} (Intro)`}
          aria-label={resetLabel}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onReset}
          // On the side that the handle leaves free.
          className={cx('absolute bottom-1.5 size-6 grid place-items-center rounded-full bg-black/55 text-white hover:bg-black/80', x < 0.5 ? 'right-1.5' : 'left-1.5')}
        >
          {resetIcon}
        </button>
      )}
    </div>
  )
}

// ─── Popover ────────────────────────────────────────────────────────────────

/**
 * `over` covers the column from below its tabs and `under` hangs from the
 * picture of its trigger; both scroll rather than move. `corner` hangs from a
 * small button and moves up when it does not fit, and `upon` covers its trigger.
 */
type Side = 'right' | 'left' | 'top' | 'bottom' | 'over' | 'under' | 'corner' | 'upon'

const GAP = 10
const EDGE = 12
/** Height that a panel that scrolls is given, if it has that much to show, even when its trigger is far down. */
const ROOM = 480

/** Fields and sliders need the focus; any other press would only take it away. */
const leaveFocus = (e: ReactMouseEvent) => {
  if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
}

/**
 * Floating panel anchored to its trigger and kept inside the window. Closes on
 * Escape or on a click elsewhere; the click still reaches what was clicked.
 */
export function Popover({
  open,
  onClose,
  anchor,
  side,
  width,
  title,
  icon,
  action,
  children,
  align = 'center',
  bare = false,
  dark = false,
  at,
  point = null,
  keepFocus = false,
}: {
  open: boolean
  onClose: () => void
  anchor: RefObject<HTMLElement | null>
  side: Side
  width: number
  title: string
  /** Takes the place of the close button: pressing elsewhere closes it. */
  icon?: ReactNode
  /** Control at the end of the title bar, next to an icon. */
  action?: ReactNode
  children: ReactNode
  align?: 'start' | 'center' | 'end'
  /** Without title bar or padding, for content that brings its own. */
  bare?: boolean
  /** On the tone of the controls, for content made of cards. */
  dark?: boolean
  /** Changes when the anchor becomes another element, to follow it. */
  at?: string | null
  /** Where on screen it hangs from, when it is not from its trigger. */
  point?: Point | null
  /** Pressing its buttons leaves the words selected on the canvas alone. */
  keepFocus?: boolean
}) {
  const portal = useContext(PortalContext)
  return portal
    ? createPortal(
        <AnimatePresence>
          {open && (
            <PopoverPanel onClose={onClose} anchor={anchor} side={side} width={width} title={title} icon={icon} action={action} align={align} bare={bare} dark={dark} at={at} point={point} keepFocus={keepFocus}>
              {children}
            </PopoverPanel>
          )}
        </AnimatePresence>,
        portal,
      )
    : null
}

function PopoverPanel({ onClose, anchor, side, width, title, icon, action, children, align, bare, dark, at, point, keepFocus }: Omit<Parameters<typeof Popover>[0], 'open'>) {
  const ref = useRef<HTMLDivElement>(null)
  const { scale } = useColumns()
  /** False while it fades out, when it is no longer the one to close. */
  const present = useIsPresent()
  const [position, setPosition] = useState<{ left: number; top: number; maxHeight: number } | null>(null)

  useLayoutEffect(() => {
    const place = () => {
      const node = ref.current
      const trigger = point ? new DOMRect(point.x, point.y) : anchor.current?.getBoundingClientRect()
      if (!node || !trigger) return
      const height = node.scrollHeight
      const across = node.offsetWidth
      const along = (start: number, size: number, own: number) => (align === 'start' ? start : align === 'end' ? start + size - own : start + size / 2 - own / 2)
      // The panels are columns: side popovers clear the whole column, so
      // they always line up whichever control opened them.
      const column = anchor.current?.closest('[data-popover], [data-column]')?.getBoundingClientRect() ?? trigger
      const raw = {
        right: { left: column.right + GAP, top: along(trigger.top, trigger.height, height) },
        left: { left: column.left - GAP - across, top: along(trigger.top, trigger.height, height) },
        top: { left: along(trigger.left, trigger.width, across), top: trigger.top - GAP - height },
        bottom: { left: along(trigger.left, trigger.width, across), top: trigger.bottom + GAP },
        over: { left: column.left + 10 * scale, top: column.top + 104 * scale },
        under: { left: trigger.left, top: (anchor.current?.querySelector('[data-anchor]')?.getBoundingClientRect() ?? trigger).bottom + 8 },
        corner: { left: trigger.left + 2, top: trigger.bottom + 4 },
        upon: { left: trigger.left, top: trigger.top + trigger.height / 2 - height / 2 },
      }[side]
      const pinned = side === 'over' || side === 'under'
      const top = Math.max(EDGE, Math.min(raw.top, window.innerHeight - EDGE - (pinned ? Math.min(height, ROOM) : height)))
      const left = Math.max(EDGE, Math.min(raw.left, window.innerWidth - EDGE - across))
      setPosition((p) => {
        const next = { left: Math.round(left), top: Math.round(top), maxHeight: window.innerHeight - EDGE - (pinned ? Math.round(top) : EDGE) }
        return p && p.left === next.left && p.top === next.top && p.maxHeight === next.maxHeight ? p : next
      })
    }
    place()
    const observer = new ResizeObserver(place)
    if (ref.current?.firstElementChild) observer.observe(ref.current.firstElementChild)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [anchor, side, width, align, at, point, scale])

  useEffect(() => {
    if (!present) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element
      // Popovers opened from this one live outside its DOM but belong to it.
      if (ref.current?.contains(target) || (!point && anchor.current?.contains(target))) return
      if (target.closest?.('[data-keep-popover]')) return
      const other = target.closest?.('[data-popover]')
      if (other && ref.current && ref.current.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) return
      onClose()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const open = document.querySelectorAll('[data-popover]')
      if (open[open.length - 1] !== ref.current) return
      // The one below listens here too, and by its turn it would be the last.
      e.stopImmediatePropagation()
      onClose()
      anchor.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [anchor, point, onClose, present])

  const origin = { right: 'left center', left: 'right center', top: 'center bottom', bottom: 'center top', over: 'left top', under: 'left top', corner: 'left top', upon: 'left center' }[side]
  return (
    <motion.div
      ref={ref}
      data-popover={present || undefined}
      role="dialog"
      aria-label={title}
      onMouseDown={keepFocus ? leaveFocus : undefined}
      variants={popover}
      initial="hidden"
      animate={position ? 'visible' : 'hidden'}
      exit="exit"
      className={cx(css.panel, css.thinScroll, 'fixed z-[60] shadow-[0_10px_20px_-5px_rgba(0,0,0,0.5),0_24px_60px_-12px_rgba(0,0,0,0.45),0_0_0_1px_var(--ds-line)]')}
      // It is placed in px of the screen: only what is in it is made larger.
      style={{ width: width * scale, maxWidth: `calc(100vw - ${2 * EDGE}px)`, background: dark ? '#000' : undefined, left: position?.left ?? 0, top: position?.top ?? 0, maxHeight: position?.maxHeight, transformOrigin: origin }}
    >
      <div style={{ zoom: scale }}>
        <Enlarged>
          {bare ? (
            children
          ) : (
            <>
              <header className={cx('flex items-center justify-between', icon ? 'h-[46px] px-[13px]' : 'h-11 pl-3 pr-2')}>
                <h2 className={cx('flex items-center gap-1.5 font-medium', icon ? 'text-[16px]' : 'text-[14px]')}>
                  {icon}
                  {title}
                </h2>
                {icon ? (
                  action
                ) : (
                  <button type="button" onClick={onClose} aria-label="Cerrar" className="size-7 grid place-items-center rounded-[6px] text-[var(--ink-3)] hover:bg-[var(--active)] hover:text-[var(--ink)]">
                    <IconX size={15} />
                  </button>
                )}
              </header>
              <div className={cx('px-[10px] pb-[10px] grid grid-cols-1 gap-3', icon ? 'pt-1' : null)}>{children}</div>
            </>
          )}
        </Enlarged>
      </div>
    </motion.div>
  )
}

/**
 * Small slider icon that opens the fine settings of a section.
 *
 * @param plain Without a title, for one or two controls that say it all.
 */
export function MoreButton({ title, icon = <IconSettings size={19} />, children, width = 200, side = 'corner', bare, plain, className }: { title: string; icon?: ReactNode; children: ReactNode; width?: number; side?: Side; bare?: boolean; plain?: boolean; className?: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      <button ref={ref} type="button" title={title} aria-label={title} aria-expanded={open} onClick={() => setOpen((o) => !o)} className={cx('grid place-items-center rounded-[6px] transition-colors hover:text-[var(--ink)]', className ?? 'size-6 -mr-0.5 hover:bg-[var(--active)]', open ? 'bg-[var(--active)] text-[var(--ink)]' : 'text-[var(--ink-2)]')}>
        {icon}
      </button>
      <Popover open={open} onClose={close} anchor={ref} side={side} width={width} title={title} bare={bare || plain}>
        {plain ? <div className="p-2 grid grid-cols-1 gap-2">{children}</div> : children}
      </Popover>
    </>
  )
}

/** Local open state plus the ref a popover needs. */
export function usePopover<T extends HTMLElement = HTMLButtonElement>() {
  const ref = useRef<T>(null)
  const [open, setOpen] = useState(false)
  return { ref, open, toggle: useCallback(() => setOpen((o) => !o), []), close: useCallback(() => setOpen(false), []), show: useCallback(() => setOpen(true), []) }
}

/**
 * What there is to do about whatever opens over the studio: it takes the focus,
 * gives it back once it is gone and closes with Escape.
 */
export function useModal(ref: RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!open) return
    const active = document.activeElement as HTMLElement | null
    // While developing, effects run twice, and the second time it is already in here.
    if (!ref.current?.contains(active)) opener.current = active
    ref.current?.focus()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Those opened from it go first.
      const node = ref.current
      if (node && Array.from(document.querySelectorAll('[data-popover]')).some((other) => node.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING)) return
      e.stopPropagation()
      onClose()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      opener.current?.focus()
    }
  }, [ref, open, onClose])
}

/**
 * Centred dialog over the studio.
 *
 * @param compact As tall as what is in it, for something under way: the rest of
 *   the studio waits in the dark, and pressing there does not close it.
 */
export function Dialog({ open, onClose, title, width, compact = false, children }: { open: boolean; onClose: () => void; title: string; width: number; compact?: boolean; children: ReactNode }) {
  const portal = useContext(PortalContext)
  const ref = useRef<HTMLDivElement>(null)
  useModal(ref, open, onClose)

  return portal
    ? createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              className={cx('fixed inset-0 z-[70] flex justify-center', compact ? 'items-center p-3 bg-black/60' : 'px-3 pt-3 pb-[88px]')}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={EASE}
              onPointerDown={(e) => {
                if (e.target === e.currentTarget && !compact) onClose()
              }}
            >
              <motion.div
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                tabIndex={-1}
                variants={popover}
                initial="hidden"
                animate="visible"
                exit="exit"
                className={cx(css.panel, compact ? 'max-h-full' : 'h-full', 'flex flex-col outline-none shadow-[0_30px_90px_-10px_rgba(0,0,0,0.8),0_0_0_1px_var(--ds-line)]')}
                style={{ width, maxWidth: '100%' }}
              >
                <header className="relative shrink-0 h-16 grid place-items-center">
                  <h2 className="text-[17px] font-medium">{title}</h2>
                  <button type="button" onClick={onClose} aria-label="Cerrar" className="absolute right-4 top-4 size-8 grid place-items-center rounded-[6px] bg-[var(--control)] hover:bg-[var(--over)]">
                    <IconX size={17} />
                  </button>
                </header>
                <div className={cx(css.thinScroll, 'min-h-0 flex-1 px-5 pb-6')}>{children}</div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        portal,
      )
    : null
}
