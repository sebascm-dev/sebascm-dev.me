// Browser windows: whose they look like, their shape and their address.

export type BrowserId = 'safari' | 'chrome' | 'arc'

/** Settings shared by every browser window of a slide. */
export type WindowOptions = {
  /** Size of the controls, in %. */
  scale: number
  /** Id of one of WINDOW_RATIOS. */
  ratio: string
}

export const DEFAULT_WINDOW: WindowOptions = { scale: 100, ratio: 'auto' }

export const WINDOW_SCALE = { min: 50, max: 200 } as const

/** Shapes of the page; without one, it takes that of the screenshot. */
export const WINDOW_RATIOS: { id: string; label: string; ratio: number | null }[] = [
  { id: 'auto', label: 'Automática', ratio: null },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '5:4', label: '5:4', ratio: 5 / 4 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
  { id: '5:8', label: '5:8', ratio: 5 / 8 },
  { id: '1:2', label: '1:2', ratio: 1 / 2 },
]

export const windowRatio = (id: string): number | null => WINDOW_RATIOS.find((r) => r.id === id)?.ratio ?? null

/** Height of the bars over the width of the window, at 100 %. */
const BAR: Record<BrowserId, number> = { safari: 0.041, chrome: 0.069, arc: 0 }

/** Reads the id of a variant, `<browser>-<light|dark>`. */
export function browserStyle(variantId: string): { browser: BrowserId; dark: boolean } {
  const [browser, theme] = variantId.split('-')
  return { browser: browser in BAR ? (browser as BrowserId) : 'safari', dark: theme === 'dark' }
}

export const browserBar = (variantId: string, scale: number): number => (BAR[browserStyle(variantId).browser] * scale) / 100

/** Corner radius of the window over its width. Arc's page has square corners. */
export const windowRadius = (variantId: string, scale: number): number => (browserStyle(variantId).browser === 'arc' ? 0.0015 : (0.01 * scale) / 100)

/** Ids of the first two windows, still present in saved slides. */
export function migrateWindowId(variantId: string): string {
  return variantId === 'light' || variantId === 'dark' ? `safari-${variantId}` : variantId
}

/** What the bars show of an address: no protocol, and the host on its own. */
export function addressParts(url: string): { host: string; path: string } {
  const bare = url.trim().replace(/^[a-z]+:\/\//i, '').replace(/^www\./i, '')
  const cut = bare.search(/[/?#]/)
  const path = cut === -1 ? '' : bare.slice(cut)
  return { host: cut === -1 ? bare : bare.slice(0, cut), path: path === '/' ? '' : path }
}
