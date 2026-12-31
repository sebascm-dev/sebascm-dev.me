import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Sidebar, SidebarProvider, SidebarToggle } from '../Sidebar'
import { readSidebar, type SidebarState } from '../sidebarCookies'

let pathname = '/admin'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

/** @param cramped Whether the studio and the sidebar do not fit in the window. */
const windowIs = (cramped: boolean) =>
  vi.stubGlobal('matchMedia', () => ({ matches: cramped, addEventListener: () => {}, removeEventListener: () => {} }))

const page = (studio: SidebarState['studio'] = null) => (
  <SidebarProvider initial={{ panel: true, studio }}>
    <Sidebar>Menú<SidebarToggle inside /></Sidebar>
    <SidebarToggle />
    <textarea aria-label="Notas" />
  </SidebarProvider>
)
const closed = () => screen.getByText('Menú').hasAttribute('data-closed')

describe('Sidebar', () => {
  beforeEach(() => {
    pathname = '/admin'
    windowIs(false)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('hides and shows with the button', () => {
    render(page())
    expect(closed()).toBe(false)
    const hide = screen.getByRole('button', { name: /^Ocultar el panel/ })
    expect(hide.closest('aside')).not.toBeNull()
    fireEvent.click(hide)
    expect(closed()).toBe(true)
    const show = screen.getByRole('button', { name: /^Mostrar el panel/ })
    expect(show.closest('aside')).toBeNull()
    fireEvent.click(show)
    expect(closed()).toBe(false)
  })

  it('answers to Ctrl B, but not while writing', () => {
    render(page())
    fireEvent.keyDown(screen.getByLabelText('Notas'), { key: 'b', ctrlKey: true })
    expect(closed()).toBe(false)
    fireEvent.keyDown(document.body, { key: 'b', ctrlKey: true })
    expect(closed()).toBe(true)
  })

  it('keeps the studio apart from the rest of the panel', () => {
    const { rerender } = render(page())
    pathname = '/admin/mockups'
    rerender(page())
    expect(closed()).toBe(false)
    fireEvent.click(screen.getByRole('button'))
    expect(closed()).toBe(true)
    pathname = '/admin/projects'
    rerender(page())
    expect(closed()).toBe(false)
  })

  it('starts hidden in the studio only where both do not fit', () => {
    windowIs(true)
    pathname = '/admin/mockups'
    render(page())
    expect(closed()).toBe(true)
    fireEvent.click(screen.getByRole('button'))
    expect(closed()).toBe(false)
  })

  it.each([true, false])('keeps in the studio what was chosen, whatever the window is (%s)', (chosen) => {
    windowIs(chosen)
    pathname = '/admin/mockups'
    render(page(chosen))
    expect(closed()).toBe(!chosen)
  })
})

describe('readSidebar', () => {
  it('starts in sight in the panel and leaves the studio to the window', () => {
    expect(readSidebar(() => undefined)).toEqual({ panel: true, studio: null })
  })

  it('brings back what was chosen', () => {
    const jar: Record<string, string> = { 'admin-sidebar': 'closed', 'admin-sidebar-studio': 'open' }
    expect(readSidebar((name) => jar[name])).toEqual({ panel: false, studio: true })
    jar['admin-sidebar-studio'] = 'closed'
    expect(readSidebar((name) => jar[name]).studio).toBe(false)
  })
})
