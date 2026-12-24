// What stands for a screenshot in the templates until there is one: a made-up
// panel for windows and a made-up app for phones, drawn with a few shapes.

import type { SlotMedia } from './document'
import { svgDataUrl } from './svg'

const COLORS = { ink: '#1a1b2e', soft: '#8a8ea6', line: '#e9ebf4', wash: '#f6f7fc', main: '#5b5bf6', warm: '#ff7a59', mint: '#22c59a' }
const PALETTE = ['#ffffff', COLORS.main, COLORS.warm, COLORS.mint, COLORS.ink]

const box = (x: number, y: number, width: number, height: number, fill: string, radius = 0, more = '') => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}" ${more}/>`
const disc = (x: number, y: number, radius: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`
const words = (x: number, y: number, size: number, content: string, { fill = COLORS.ink, weight = 600, anchor = 'start' } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${content}</text>`
const quiet = { fill: COLORS.soft, weight: 500 }

/** A smooth line through some heights, evenly spread. */
function curve(x: number, y: number, width: number, height: number, heights: number[]): string {
  const step = width / (heights.length - 1)
  const at = (i: number) => [x + i * step, y + height * (1 - heights[i])]
  return heights.slice(1).reduce((path, _, i) => {
    const [[ax, ay], [bx, by]] = [at(i), at(i + 1)]
    return `${path}C${ax + step / 2} ${ay} ${bx - step / 2} ${by} ${bx} ${by}`
  }, `M${at(0).join(' ')}`)
}

const picture = (width: number, height: number, content: string) =>
  svgDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Inter, 'Segoe UI', system-ui, sans-serif" letter-spacing="-0.02em"><defs><linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7b6cff"/><stop offset="1" stop-color="#4b3df0"/></linearGradient><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${COLORS.main}" stop-opacity="0.32"/><stop offset="1" stop-color="${COLORS.main}" stop-opacity="0"/></linearGradient></defs>${box(0, 0, width, height, '#ffffff')}${content}</svg>`,
  )

function panel(): string {
  const stats: [string, string, string, string][] = [
    ['Ingresos', '24.860 €', '+18 %', COLORS.mint],
    ['Pedidos', '1.284', '+9 %', COLORS.mint],
    ['Devoluciones', '1,2 %', '−0,4 %', COLORS.warm],
  ]
  const orders: [string, string, string][] = [
    ['Lucía Marín', '148 €', COLORS.main],
    ['Hugo Vidal', '92 €', COLORS.warm],
    ['Carla Soto', '310 €', COLORS.mint],
    ['Mario Rey', '64 €', '#f5b83d'],
  ]
  const trend = curve(376, 560, 712, 280, [0.2, 0.36, 0.3, 0.52, 0.46, 0.7, 0.62, 0.92])
  return picture(
    1600,
    1000,
    [
      box(0, 0, 270, 1000, COLORS.wash),
      box(36, 36, 44, 44, 'url(#m)', 13),
      words(96, 67, 26, 'Norte', { weight: 700 }),
      box(20, 122, 230, 54, '#ffffff', 14),
      ...['Resumen', 'Pedidos', 'Productos', 'Clientes', 'Informes', 'Ajustes'].flatMap((name, i) => [box(40, 138 + i * 62, 22, 22, i === 0 ? COLORS.main : '#cfd3e4', 7), words(80, 156 + i * 62, 20, name, i === 0 ? {} : quiet)]),
      words(330, 88, 44, 'Resumen', { weight: 700 }),
      words(330, 124, 20, 'Así va tu tienda esta semana', quiet),
      box(1370, 52, 180, 56, COLORS.ink, 28),
      words(1460, 87, 20, 'Nuevo pedido', { fill: '#ffffff', anchor: 'middle' }),
      ...stats.flatMap(([name, value, change, fill], i) => [
        box(330 + i * 414, 170, 392, 196, '#ffffff', 26, `stroke="${COLORS.line}" stroke-width="2"`),
        words(362 + i * 414, 222, 20, name, quiet),
        words(362 + i * 414, 292, 50, value, { weight: 700 }),
        words(362 + i * 414, 336, 20, change, { fill }),
      ]),
      box(330, 396, 806, 554, '#ffffff', 26, `stroke="${COLORS.line}" stroke-width="2"`),
      words(362, 450, 24, 'Ventas'),
      words(362, 482, 18, 'Últimos siete días', quiet),
      ...[0, 1, 2, 3].map((i) => box(376, 560 + i * 93, 712, 2, COLORS.line)),
      `<path d="${trend}V840H376Z" fill="url(#a)"/><path d="${trend}" fill="none" stroke="${COLORS.main}" stroke-width="6" stroke-linecap="round"/>`,
      disc(1088, 582, 11, COLORS.main),
      ...['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((day, i) => words(390 + i * 114, 900, 18, day, quiet)),
      box(1158, 396, 392, 554, '#ffffff', 26, `stroke="${COLORS.line}" stroke-width="2"`),
      words(1190, 450, 24, 'Últimos pedidos'),
      ...orders.flatMap(([name, price, fill], i) => [disc(1214, 520 + i * 106, 25, fill), words(1256, 516 + i * 106, 20, name), words(1256, 543 + i * 106, 17, 'Hace un momento', quiet), words(1518, 528 + i * 106, 20, price, { anchor: 'end' })]),
    ].join(''),
  )
}

function app(): string {
  const moves: [string, string, string, string][] = [
    ['Supermercado', 'Hoy, 12:40', '−42,10 €', COLORS.warm],
    ['Nómina', 'Ayer, 09:00', '+1.850 €', COLORS.mint],
    ['Gimnasio', 'Lunes, 08:15', '−35,00 €', COLORS.main],
    ['Tren a Sevilla', 'Domingo, 18:02', '−24,60 €', '#f5b83d'],
  ]
  return picture(
    1206,
    2622,
    [
      words(84, 310, 44, 'Hola, Lucía', quiet),
      words(84, 384, 74, 'Tu dinero', { weight: 700 }),
      disc(1062, 334, 62, COLORS.warm),
      box(72, 470, 1062, 610, 'url(#m)', 84),
      words(144, 590, 44, 'Saldo disponible', { fill: '#dcd9ff', weight: 500 }),
      words(144, 730, 128, '4.268,30 €', { fill: '#ffffff', weight: 700 }),
      `<path d="${curve(144, 800, 918, 190, [0.1, 0.4, 0.25, 0.6, 0.5, 0.95])}" fill="none" stroke="#ffffff" stroke-width="12" stroke-linecap="round" opacity="0.85"/>`,
      ...['Enviar', 'Pedir', 'Pagar', 'Más'].flatMap((name, i) => [box(84 + i * 272, 1160, 222, 200, COLORS.wash, 60), disc(195 + i * 272, 1236, 34, [COLORS.main, COLORS.mint, COLORS.warm, COLORS.soft][i]), words(195 + i * 272, 1330, 38, name, { anchor: 'middle' })]),
      words(84, 1500, 56, 'Movimientos', { weight: 700 }),
      ...moves.flatMap(([name, when, amount, fill], i) => [
        box(84, 1556 + i * 196, 132, 132, `${fill}26`, 42),
        disc(150, 1622 + i * 196, 30, fill),
        words(256, 1612 + i * 196, 46, name),
        words(256, 1668 + i * 196, 36, when, quiet),
        words(1122, 1638 + i * 196, 46, amount, { anchor: 'end' }),
      ]),
      box(0, 2380, 1206, 2, COLORS.line),
      ...[0, 1, 2, 3].map((i) => box(170 + i * 268, 2434, 64, 64, i === 0 ? COLORS.main : '#cfd3e4', 20)),
    ].join(''),
  )
}

const media = (image: string, aspect: number): SlotMedia => ({ image, thumb: image, aspect, palette: PALETTE })

/** A page and a screen of an app that do not exist. */
export const SAMPLES: Record<'window' | 'phone', SlotMedia> = { window: media(panel(), 1.6), phone: media(app(), 1206 / 2622) }
