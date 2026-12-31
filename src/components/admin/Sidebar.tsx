'use client'

// La barra lateral del panel, que se esconde y se recuerda. El estudio de
// mockups va por su cuenta: allí empieza escondida si no caben los dos.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { IconLayoutSidebar } from '@tabler/icons-react'
import { SIDEBAR_COOKIES, type SidebarState } from './sidebarCookies'

type SidebarContextValue = {
  open: boolean
  toggle: () => void
}

const SidebarContext = createContext<SidebarContextValue | null>(null)

/** La barra de la página en la que se está, o null fuera del panel. */
export const useSidebar = () => useContext(SidebarContext)

const sidebarHint = (open: boolean) => `${open ? 'Ocultar' : 'Mostrar'} el panel (Ctrl B)`

const YEAR = 60 * 60 * 24 * 365

/** Hasta aquí la barra saca de la ventana parte del estudio: el mismo ancho que en studio.module.css. */
const CRAMPED = '(max-width: 1271px)'

function watchWidth(onChange: () => void) {
  const query = window.matchMedia(CRAMPED)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const useCramped = () =>
  useSyncExternalStore(
    watchWidth,
    () => window.matchMedia(CRAMPED).matches,
    () => false,
  )

const isTyping = ({ target }: Event) =>
  target instanceof HTMLElement && (target.isContentEditable || target.closest('textarea, select, input:not([type="range"], [type="file"], [type="checkbox"], [type="radio"])') !== null)

/** @param initial Lo que se recordaba: lo lee el servidor, para que la página no llegue con la barra y la pierda. */
export function SidebarProvider({ initial, children }: { initial: SidebarState; children: ReactNode }) {
  const [state, setState] = useState(initial)
  const place = usePathname().startsWith('/admin/mockups') ? 'studio' : 'panel'
  const cramped = useCramped()
  const open = state[place] ?? !cramped

  const toggle = useCallback(() => {
    document.cookie = `${SIDEBAR_COOKIES[place]}=${open ? 'closed' : 'open'}; path=/admin; max-age=${YEAR}; samesite=lax`
    setState((s) => ({ ...s, [place]: !open }))
  }, [place, open])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'b' || isTyping(event)) return
      event.preventDefault()
      if (!event.repeat) toggle()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggle])

  const value = useMemo(() => ({ open, toggle }), [open, toggle])
  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>
}

export function Sidebar({ children }: { children: ReactNode }) {
  const open = useSidebar()?.open ?? true
  return (
    <aside
      data-closed={open ? undefined : ''}
      // Escondida tampoco se llega a ella con el tabulador.
      className="sticky top-0 flex h-dvh w-(--admin-sidebar) shrink-0 flex-col border-r border-line bg-canvas transition-[margin,visibility] duration-200 ease-out motion-reduce:transition-none max-lg:hidden data-closed:invisible data-closed:-ml-(--admin-sidebar)"
    >
      {children}
    </aside>
  )
}

/** @param inside El que va dentro de la barra, para esconderla; el otro la trae de vuelta. */
export function SidebarToggle({ inside = false }: { inside?: boolean }) {
  const sidebar = useSidebar()
  if (!sidebar || sidebar.open !== inside) return null
  const hint = sidebarHint(sidebar.open)
  return (
    <button
      type="button"
      onClick={sidebar.toggle}
      title={hint}
      aria-label={hint}
      aria-expanded={sidebar.open}
      className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-active hover:text-ink max-lg:hidden ${inside ? '' : '-ml-2'}`}
    >
      <IconLayoutSidebar size={18} />
    </button>
  )
}
