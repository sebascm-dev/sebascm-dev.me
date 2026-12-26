import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ALONG, AROUND, COVER, EDGE, plotTheme } from '@/lib/project-plot'
import { groveKinds } from '@/components/ui/grove-theme'
import { cameraMove, type Rect } from '../camera'

/** Aplica el movimiento a un rectángulo, como haría el navegador con el origen en la esquina */
function move(rect: Rect, transform: string): Rect {
  const [x, y, scale] = transform.match(/-?[\d.]+/g)!.map(Number)
  return { left: rect.left * scale + x, top: rect.top * scale + y, width: rect.width * scale, height: rect.height * scale }
}

describe('la cámara', () => {
  const hero = { left: 1230, top: 420, width: 144, height: 90 }
  const plot = { left: 180, top: 160, width: 576, height: 360 }

  it.each([['baja', hero, plot], ['sube', plot, hero]])('al %s deja la captura justo encima de la otra', (_, from, to) => {
    const landed = move(from, cameraMove(from, to))
    for (const key of ['left', 'top', 'width', 'height'] as const) expect(landed[key]).toBeCloseTo(to[key], 0)
  })
})

describe('el sitio de cada proyecto', () => {
  const recent = [
    { slug: 'padel', title: 'Condado Padel Academy', description: 'Web de una academia de pádel' },
    { slug: 'fisio', title: 'App Fisioterapia', description: 'Citas de una clínica' },
  ]

  it('es el mismo que en el Hero', () => {
    const kinds = groveKinds(recent.map(({ title, description }) => ({ title, summary: description })))
    expect(recent.map((project) => plotTheme(project, recent))).toEqual(kinds.map(({ theme }) => theme))
  })

  it('también lo tienen los que ya no salen en el Hero', () => {
    expect(AROUND).toHaveProperty(plotTheme({ slug: 'otro', title: 'Otro', description: null }, recent))
  })

  it('todas sus piezas están dibujadas', () => {
    const props = [AROUND, ALONG, EDGE].flatMap((group) => Object.values(group).flat())
    const files = props.map(({ src }) => src)
    for (const theme of Object.keys(AROUND)) files.push(`/images/plots/plot-${theme}.webp`, `/images/plots/plot-${theme}-front.webp`, `/images/plots/path-${theme}.webp`)
    expect([...new Set(files)].filter((file) => !existsSync(`public${file}`))).toEqual([])
  })

  it('en móvil nada pisa el texto, que empieza bajo el tablón', () => {
    const low = Object.values(AROUND).flat().filter(({ wideOnly, y, height, x }) => !wideOnly && x > 0 && x < COVER.width && y + height / 2 > 184)
    expect(low).toEqual([])
  })
})
