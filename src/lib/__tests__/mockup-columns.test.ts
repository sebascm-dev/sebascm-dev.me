import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { COLUMNS, WIDE, WIDE_COLUMNS, useColumns } from '@/app/(admin)/admin/mockups/_components/columns'

const css = readFileSync(join(process.cwd(), 'src/app/(admin)/admin/mockups/_components/studio.module.css'), 'utf8')

/** What a piece of the style sheet says of the columns. */
const said = (piece: string) => ({
  width: Number(piece.match(/--column: (\d+)px/)?.[1]),
  scale: Number(piece.match(/--scale: ([\d.]+)/)?.[1]),
})

/** A window that can be made wider or narrower. */
function fakeWindow(wide: boolean) {
  const listeners = new Set<() => void>()
  const now = { wide }
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query === WIDE && now.wide
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }))
  return {
    listeners,
    resize: (next: boolean) => {
      now.wide = next
      listeners.forEach((listener) => listener())
    },
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('columns of the mockup studio', () => {
  it('are the same in the style sheet, for any window and for a wide one', () => {
    const [narrow, wide] = css.split(`@media ${WIDE} {`)
    expect(wide).toBeDefined()
    expect(said(narrow)).toEqual({ width: COLUMNS.width, scale: COLUMNS.scale })
    expect(said(wide)).toEqual({ width: WIDE_COLUMNS.width, scale: WIDE_COLUMNS.scale })
  })

  it('leave whole px for what fills them', () => {
    expect(COLUMNS.inside).toBe(244)
    expect(WIDE_COLUMNS.inside).toBe(300)
  })

  it('follow the window', () => {
    const screen = fakeWindow(false)
    const { result, unmount } = renderHook(() => useColumns())
    expect(result.current).toBe(COLUMNS)
    act(() => screen.resize(true))
    expect(result.current).toBe(WIDE_COLUMNS)
    act(() => screen.resize(false))
    expect(result.current).toBe(COLUMNS)
    unmount()
    expect(screen.listeners.size).toBe(0)
  })
})
