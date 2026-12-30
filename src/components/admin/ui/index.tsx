// El kit del panel: una sola versión de cada pieza para todas las páginas.

import type { ComponentProps, ReactNode } from 'react'
import { IconLoader2, IconSearch, IconUpload, type Icon } from '@tabler/icons-react'
import css from './ui.module.css'

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

type ButtonLook = {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'md' | 'sm'
  /** Solo lleva un icono: necesita `aria-label`. */
  square?: boolean
}

/** El aspecto de un botón, para ponérselo también a un enlace. */
export const buttonLook = ({ variant = 'secondary', size = 'md', square = false }: ButtonLook = {}, className?: string) => ({
  className: cx(css.button, className),
  'data-variant': variant,
  'data-size': size,
  'data-square': square || undefined,
})

export function Button({
  variant,
  size,
  square,
  className,
  pending = false,
  disabled,
  icon,
  children,
  type = 'button',
  ...props
}: ComponentProps<'button'> & ButtonLook & { pending?: boolean; icon?: ReactNode }) {
  return (
    <button
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...buttonLook({ variant, size, square }, className)}
      {...props}
    >
      {pending ? <IconLoader2 size={16} className={css.spin} aria-hidden="true" /> : icon}
      {children}
    </button>
  )
}

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cx(css.card, className)} {...props} />
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx(css.cardFooter, className)} {...props} />
}

/** Título de una tarjeta, con lo que vaya a su derecha. */
export function CardTitle({ id, icon: Glyph, children, aside }: { id?: string; icon?: Icon; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex min-h-13 items-center justify-between gap-3 border-b border-line px-4 py-2 sm:px-5">
      <h2 id={id} className="flex min-w-0 items-center gap-2.5 text-sm font-medium">
        {Glyph && <Glyph size={16} className="shrink-0 text-muted" aria-hidden="true" />}
        <span className="truncate">{children}</span>
      </h2>
      {aside}
    </div>
  )
}

export const inputClass = css.input
export const labelClass = css.label

export function Field({
  label,
  hint,
  icon: Glyph,
  className,
  ...props
}: ComponentProps<'input'> & { label: ReactNode; hint?: string; icon?: Icon }) {
  return (
    <label className={cx('block min-w-0', className)}>
      <span className={css.label}>{label}</span>
      <span className={cx('block', Glyph && css.withIcon)}>
        {Glyph && <Glyph size={16} aria-hidden="true" />}
        <input className={css.input} {...props} />
      </span>
      {hint && <span className="mt-1.5 block text-xs text-faint">{hint}</span>}
    </label>
  )
}

export function SearchField({ className, ...props }: ComponentProps<'input'>) {
  return (
    <span className={cx('block min-w-0', css.withIcon, className)}>
      <IconSearch size={16} aria-hidden="true" />
      <input type="search" className={css.input} {...props} />
    </span>
  )
}

export function Switch({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return <input type="checkbox" className={cx(css.switch, className)} {...props} />
}

/** Casilla con su texto. */
export function Check({ children, className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <label className={cx(css.check, className)}>
      <input type="checkbox" {...props} />
      <span>{children}</span>
    </label>
  )
}

/** Zona para archivos: el campo nativo la cubre entera, así que también admite soltarlos encima. */
export function FileDrop({
  title,
  hint,
  icon: Glyph = IconUpload,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'type' | 'title'> & { title: string; hint?: string; icon?: Icon }) {
  return (
    <label className={cx(css.drop, className)}>
      <Glyph size={18} aria-hidden="true" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">{title}</span>
        {hint && <span className="mt-0.5 block text-xs text-faint">{hint}</span>}
      </span>
      <input type="file" title="" {...props} />
    </label>
  )
}

export const segmentedClass = css.segmented
export const tabsClass = css.tabs

const TONES = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad', idle: 'bg-faint', data: 'bg-data' }

/** Punto de color con su palabra: el color nunca va solo. */
export function Status({ tone, children, className }: { tone: keyof typeof TONES; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2 text-[13px] whitespace-nowrap text-ink', className)}>
      <span aria-hidden="true" className={cx('size-2 shrink-0 rounded-full', TONES[tone])} />
      {children}
    </span>
  )
}

/** Dato corto dentro de una pastilla: un repositorio, una rama, un número. */
export function Pill({ children, className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      className={cx('inline-flex h-6 min-w-0 items-center gap-1.5 rounded-full bg-raised px-2.5 text-xs text-muted', className)}
      {...props}
    >
      {children}
    </span>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded border border-line bg-canvas px-1.5 font-sans text-[11px] text-muted">
      {children}
    </kbd>
  )
}

export function EmptyState({
  icon: Glyph,
  title,
  children,
  action,
}: {
  icon: Icon
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-xl border border-line bg-card text-muted">
        <Glyph size={22} aria-hidden="true" />
      </span>
      <p className="text-sm font-medium">{title}</p>
      {children && <p className="mt-1.5 max-w-sm text-sm text-pretty text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx(css.skeleton, className)} />
}
