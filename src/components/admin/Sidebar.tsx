'use client'

// La barra lateral del panel, que se esconde y se recuerda. El estudio de
// mockups va por su cuenta: allí empieza escondida para dejarle sitio al lienzo.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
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

export const sidebarHint = (open: boolean) => `${open ? 'Ocultar' : 'Mostrar'} el panel (Ctrl B)`

const YEAR = 60 * 60 * 24 * 365

const isTyping = ({ target }: Event) =>
  target instanceof HTMLElement && (target.isContentEditable || target.closest('textarea, select, input:not([type="range"], [type="file"], [type="checkbox"], [type="radio"])') !== null)

/** @param initial Lo que se recordaba: lo lee el servidor, para que la página no llegue con la barra y la pierda. */
export function SidebarProvider({ initial, children }: { initial: SidebarState; children: ReactNode }) {
  const [state, setState] = useState(initial)
  const place = usePathname().startsWith('/admin/mockups') ? 'studio' : 'panel'
  const open = state[place]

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
      className="w-56 shrink-0 flex flex-col border-r border-[#1a1a1a] bg-[#0d0d0d] sticky top-0 h-screen transition-[margin,visibility] duration-200 ease-out motion-reduce:transition-none data-closed:-ml-56 data-closed:invisible"
    >
      {children}
    </aside>
  )
}

export function SidebarToggle({ besideSettings = false }: { besideSettings?: boolean }) {
  const sidebar = useSidebar()
  if (!sidebar || sidebar.open !== besideSettings) return null
  const hint = sidebarHint(sidebar.open)
  return (
    <button
      type="button"
      onClick={sidebar.toggle}
      title={hint}
      aria-label={hint}
      aria-expanded={sidebar.open}
      className={`${besideSettings ? 'size-9' : '-my-1.5 -ml-2 size-8'} shrink-0 grid place-items-center rounded-lg text-gray-400 hover:text-white hover:bg-[#1a1a1a] transition-colors cursor-pointer`}
    >
      <IconLayoutSidebar size={18} />
    </button>
  )
}
