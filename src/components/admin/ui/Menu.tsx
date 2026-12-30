'use client'

// Menú desplegable sobre la API Popover del navegador: se cierra solo al pulsar
// fuera o con Esc, y devuelve el foco al botón.

import { useId, useRef, type ComponentProps, type KeyboardEvent, type ReactNode } from 'react'
import Link from 'next/link'
import type { Icon } from '@tabler/icons-react'
import css from './ui.module.css'

/** Separación con el botón y con el borde de la ventana. */
const GAP = 6
const MARGIN = 8

type MenuProps = {
  /** Nombre del menú para quien usa un lector de pantalla. */
  label: string
  trigger: ReactNode
  /** Aspecto del botón: lo que devuelve `buttonLook`, por ejemplo. */
  look?: Pick<ComponentProps<'button'>, 'className' | 'title'>
  children: ReactNode
}

export function Menu({ label, trigger, look, children }: MenuProps) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)

  /** Debajo del botón y alineado a su derecha; si no cabe, encima. */
  const place = () => {
    const menu = list.current!
    const at = button.current!.getBoundingClientRect()
    const { offsetWidth: width, offsetHeight: height } = menu
    const fits = at.bottom + GAP + height <= innerHeight - MARGIN
    menu.style.left = `${Math.max(MARGIN, Math.min(at.right - width, innerWidth - width - MARGIN))}px`
    menu.style.top = `${fits ? at.bottom + GAP : Math.max(MARGIN, at.top - GAP - height)}px`
  }

  const items = () => Array.from(list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])

  const onKeyDown = (event: KeyboardEvent) => {
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLElement)
    const next = {
      ArrowDown: (at + 1) % all.length,
      ArrowUp: (at - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    all[next]?.focus()
  }

  return (
    <>
      <button ref={button} type="button" aria-haspopup="menu" aria-label={label} popoverTarget={id} {...look}>
        {trigger}
      </button>
      <div
        ref={list}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        className={css.menu}
        onKeyDown={onKeyDown}
        onToggle={(event) => {
          if (event.newState !== 'open') return
          place()
          items()[0]?.focus({ preventScroll: true })
        }}
        // Elegir algo lo cierra.
        onClick={(event) => {
          if ((event.target as Element).closest('[role="menuitem"]')) list.current?.hidePopover()
        }}
      >
        {children}
      </div>
    </>
  )
}

type ItemProps = { icon: Icon; children: ReactNode }

export function MenuItem({ icon: Glyph, children, danger, ...props }: ItemProps & { danger?: boolean } & ComponentProps<'button'>) {
  return (
    <button type="button" role="menuitem" data-danger={danger || undefined} className={css.menuItem} {...props}>
      <Glyph size={16} aria-hidden="true" />
      {children}
    </button>
  )
}

export function MenuLink({ icon: Glyph, children, href, external }: ItemProps & { href: string; external?: boolean }) {
  const inside = (
    <>
      <Glyph size={16} aria-hidden="true" />
      {children}
    </>
  )
  return external ? (
    <a role="menuitem" href={href} target="_blank" rel="noopener noreferrer" className={css.menuItem}>
      {inside}
    </a>
  ) : (
    <Link role="menuitem" href={href} prefetch={false} className={css.menuItem}>
      {inside}
    </Link>
  )
}
