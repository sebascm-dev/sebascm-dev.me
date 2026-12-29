import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AROUND, BESIDE, COVER, plotTheme } from '@/lib/project-plot'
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

  it('mantiene el centro y el ancho de la portada alineados durante todo el fundido', () => {
    const far = { left: 868, top: 386, width: 214, height: 134 }
    const near = { left: 167.82, top: 204.52, width: 558.01, height: 348.75 }
    const interpolate = (from: Rect, to: Rect, t: number) => {
      const end = move(from, cameraMove(from, to))
      const lerp = (a: number, b: number) => a + (b - a) * t
      return [
        lerp(from.left + from.width / 2, end.left + end.width / 2),
        lerp(from.top + from.height / 2, end.top + end.height / 2),
        lerp(from.width, end.width),
      ]
    }
    for (const t of [0, .1, .25, .5, .75, .9, 1]) {
      const incoming = interpolate(near, far, 1 - t)
      interpolate(far, near, t).forEach((value, i) => expect(Math.abs(value - incoming[i])).toBeLessThan(.02))
    }
  })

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
    const props = [...Object.values(AROUND).flat(), ...Object.values(BESIDE).flat(2)]
    const files = props.map(({ src }) => src)
    for (const theme of Object.keys(AROUND)) files.push(`/images/plots/plot-${theme}.webp`, `/images/plots/plot-${theme}-front.webp`, `/images/plots/bend-${theme}.webp`)
    expect([...new Set(files)].filter((file) => !existsSync(`public${file}`))).toEqual([])
  })

  it('en móvil nada pisa el texto, que empieza bajo el tablón', () => {
    const low = Object.values(AROUND).flat().filter(({ wideOnly, y, height, x }) => !wideOnly && x > 0 && x < COVER.width && y + height / 2 > 184)
    expect(low).toEqual([])
  })
})
