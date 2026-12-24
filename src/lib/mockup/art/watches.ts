// Watches seen from the front, in units of a case 1000 wide: the band goes
// from the top of the drawing to its bottom, with the case in the middle.

import type { Body } from './types'
import { bevel, bodyTone, circle, inset, path, roundRect, shade, smoothRect, smoothRects, type Box, type Pen, type Profile, type Stop } from './pen'

const POLISHED: Profile = [[0, -0.6], [0.1, -0.1], [0.24, 0.7], [0.4, 0.15], [0.58, -0.3], [0.74, 0.1], [0.88, 0.5], [1, -0.55]]
const BLASTED: Profile = [[0, -0.62], [0.15, -0.38], [0.45, -0.12], [0.72, 0.04], [0.86, 0.12], [0.93, 0.55], [1, 0.5]]

type Look = { color: string; band: string }

/** The same drawing upside down, for the lower half of a band. */
const flipped = (height: number) => (y: number) => height - y

// ─── Apple Watch Ultra ──────────────────────────────────────────────────────

function drawOceanBand(pen: Pen, { color, band }: Look, height: number, reach: number, y: (value: number) => number) {
  const metal = bodyTone(color)
  // Ends of the loop that holds the band, behind it.
  for (const x of [222, 778]) {
    const loop = circle(x, y(155), 62, 70)
    pen.draw(loop, { fill: pen.radial([x + (x < 500 ? -14 : 14), y(142)], 72, [[0, shade(metal, 0.45)], [0.35, shade(metal, 0.05)], [0.72, shade(metal, -0.6)], [1, shade(metal, -0.88)]]) })
    pen.draw(loop, { stroke: shade(metal, -0.85), width: 3, opacity: 0.7 })
  }
  const outline = path`M232 ${y(6)}Q500 ${y(-3)} 768 ${y(6)}Q774 ${y(8)} 774 ${y(16)}L778 ${y(120)}C780 ${y(205)} 784 ${y(232)} 800 ${y(262)}C812 ${y(282)} 824 ${y(292)} 838 ${y(reach)}H162C176 ${y(292)} 188 ${y(282)} 200 ${y(262)}C216 ${y(232)} 220 ${y(205)} 222 ${y(120)}L226 ${y(16)}Q226 ${y(8)} 232 ${y(6)}Z`
  const tone = shade(band, -0.08)
  const waves: Stop[] = [[0, shade(tone, 0.06)], [0.06, shade(tone, 0.2)], [0.18, shade(tone, 0.13)], [0.27, shade(tone, -0.18)], [0.33, shade(tone, -0.24)], [0.44, shade(tone, 0.1)], [0.5, shade(tone, 0.11)], [0.62, shade(tone, -0.24)], [0.7, shade(tone, -0.38)], [0.8, shade(tone, -0.16)], [0.9, shade(tone, -0.24)], [1, shade(tone, -0.6)]]
  pen.draw(outline, { fill: pen.linear([0, y(0)], [0, y(reach)], waves) })
  pen.draw(outline, { fill: pen.linear([200, 0], [800, 0], [[0, '#000000', 0.4], [0.05, '#000000', 0.08], [0.14, '#ffffff', 0.05], [0.5, '#ffffff', 0], [0.86, '#ffffff', 0.05], [0.95, '#000000', 0.08], [1, '#000000', 0.4]]) })
  // Creases between one tube and the next.
  for (const at of [18, 84, 168]) pen.draw(path`M224 ${y(at)}Q500 ${y(at - 7)} 776 ${y(at)}`, { stroke: shade(tone, -0.5), width: 1.6, opacity: 0.35 })
}

function drawUltra(pen: Pen, look: Look, box: Box, height: number) {
  const metal = bodyTone(look.color)
  const top = box.y
  drawOceanBand(pen, look, height, top + 60, (v) => v)
  drawOceanBand(pen, look, height, top + 60, flipped(height))

  // Action button, on the left side.
  const action = roundRect({ x: -13, y: top + 521, width: 40, height: 326 }, [9, 0, 0, 9])
  pen.draw(action, { fill: pen.linear([-13, 0], [6, 0], [[0, '#8a3a06'], [0.18, '#ffa04a'], [0.42, '#f47a1c'], [0.7, '#e0650e'], [1, '#6b2c04']]) })
  pen.draw(action, { fill: pen.linear([0, top + 521], [0, top + 847], [[0, '#000000', 0.45], [0.03, '#000000', 0], [0.97, '#000000', 0], [1, '#000000', 0.55]]) })

  // Guard of the crown.
  const [from, to] = [top + 250, top + 930]
  const guard = path`M960 ${from - 40}C985 ${from - 6} 992 ${from + 2} 1012 ${from + 2}H1028Q1040 ${from + 2} 1040 ${from + 16}V${to - 16}Q1040 ${to - 2} 1028 ${to - 2}H1012C992 ${to - 2} 985 ${to + 6} 960 ${to + 40}Z`
  pen.draw(guard, { fill: pen.linear([960, 0], [1040, 0], [[0, shade(metal, -0.75)], [0.35, shade(metal, -0.55)], [0.62, shade(metal, -0.12)], [0.86, shade(metal, 0.12)], [0.95, shade(metal, -0.25)], [1, shade(metal, -0.7)]]) })
  pen.draw(guard, { fill: pen.linear([0, from], [0, to], [[0, shade(metal, 0.5), 0.6], [0.05, shade(metal, 0), 0], [0.94, '#000000', 0], [1, '#000000', 0.6]]) })
  pen.draw(roundRect({ x: 1034, y: top + 640, width: 14, height: 250 }, [0, 6, 6, 0]), { fill: pen.linear([1034, 0], [1048, 0], [[0, shade(metal, -0.85)], [0.45, shade(metal, 0.05)], [1, shade(metal, -0.7)]]) })

  // Crown: a barrel with teeth.
  const crown: Box = { x: 978, y: top + 310, width: 78, height: 232 }
  const barrel = roundRect(crown, [22, 16, 16, 22])
  pen.draw(barrel, { fill: pen.linear([0, crown.y], [0, crown.y + crown.height], [[0, shade(metal, -0.86)], [0.2, shade(metal, -0.5)], [0.5, shade(metal, -0.18)], [0.8, shade(metal, -0.55)], [1, shade(metal, -0.9)]]) })
  const teeth = 11
  for (let i = 0; i < teeth; i++) {
    // They look closer together towards the ends, where the barrel turns away.
    const angle = ((i + 0.5) / teeth - 0.5) * 2.5
    const y = crown.y + crown.height / 2 + (Math.sin(angle) / Math.sin(1.25)) * (crown.height / 2 - 8)
    const tall = 9 * Math.cos(angle) + 2
    pen.draw(roundRect({ x: 986, y: y - tall / 2, width: 66, height: tall }, tall / 2), { fill: pen.linear([986, 0], [1052, 0], [[0, shade(metal, -0.7)], [0.35, shade(metal, 0.12)], [0.75, shade(metal, 0.3)], [1, shade(metal, -0.6)]]), opacity: 0.35 + 0.6 * Math.cos(angle) })
    pen.draw(roundRect({ x: 984, y: y + tall / 2, width: 70, height: 4 }, 2), { fill: '#000000', opacity: 0.75 })
  }
  pen.draw(barrel, { stroke: shade(metal, -0.92), width: 3 })

  // Case: a blasted slope up to a sharp edge, a flat ring and the glass.
  bevel(pen, { shape: smoothRects(box, 312), depth: 36, color: look.color, profile: BLASTED, span: [box.y, box.y + box.height], corner: 420, steps: 18, lift: 0.16, drop: 0.34 })
  const ring = smoothRect(inset(box, 35), 282)
  pen.draw(ring, { fill: pen.linear([0, box.y], [0, box.y + box.height], [[0, shade(metal, 0.04)], [0.12, shade(metal, 0.1)], [0.5, shade(metal, -0.02)], [0.88, shade(metal, 0.02)], [1, shade(metal, -0.14)]]) })
  pen.draw(ring, { stroke: shade(metal, 0.62), width: 3, opacity: 0.85 })
  // Speaker.
  for (const at of [595, 640, 685]) pen.draw(circle(7, at + top - 265, 4, 9), { fill: '#050505', opacity: 0.9 })
  const glass = smoothRect(inset(box, 64), 256)
  pen.draw(glass, { stroke: shade(metal, -0.75), width: 7 })
  pen.draw(glass, { fill: '#020202' })
  for (const [width, opacity] of [[16, 0.05], [8, 0.07], [3, 0.12]]) pen.draw(glass, { stroke: '#ffffff', width, opacity, clip: glass })
}

// ─── Apple Watch ────────────────────────────────────────────────────────────

function drawSportBand(pen: Pen, { band }: Look, reach: number, y: (value: number) => number) {
  const outline = path`M247 ${y(44)}C262 ${y(14)} 380 ${y(0)} 500 ${y(0)}C620 ${y(0)} 738 ${y(14)} 753 ${y(44)}C760 ${y(60)} 764 ${y(140)} 776 ${y(196)}C790 ${y(262)} 830 ${y(300)} 890 ${y(reach)}H110C170 ${y(300)} 210 ${y(262)} 224 ${y(196)}C236 ${y(140)} 240 ${y(60)} 247 ${y(44)}Z`
  pen.draw(outline, { fill: pen.linear([0, y(0)], [0, y(reach)], [[0, shade(band, 0.42)], [0.1, shade(band, 0.26)], [0.3, shade(band, 0.08)], [0.62, shade(band, -0.04)], [0.84, shade(band, -0.22)], [1, shade(band, -0.55)]]) })
  pen.draw(outline, { fill: pen.linear([205, 0], [795, 0], [[0, '#000000', 0.3], [0.06, '#000000', 0.04], [0.3, '#ffffff', 0.04], [0.7, '#ffffff', 0.04], [0.94, '#000000', 0.04], [1, '#000000', 0.3]]) })
  pen.draw(outline, { stroke: shade(band, 0.5), width: 5, opacity: 0.22, clip: outline })
}

function drawSeries(pen: Pen, look: Look, box: Box, height: number, jet: boolean) {
  const { color } = look
  const [top, bottom] = [box.y, box.y + box.height]
  drawSportBand(pen, look, top + 80, (v) => v)
  drawSportBand(pen, look, top + 80, flipped(height))

  // Crown and the button under it, flush with the case.
  const crown: Box = { x: 975, y: top + 268, width: 80, height: 186 }
  const dark = jet ? '#1b1b1d' : bodyTone(color)
  pen.draw(roundRect(crown, [30, 22, 22, 30]), { fill: pen.linear([0, crown.y], [0, crown.y + crown.height], [[0, shade(dark, -0.6)], [0.16, shade(dark, 0.3)], [0.4, shade(dark, -0.15)], [0.7, shade(dark, -0.5)], [0.88, shade(dark, 0.08)], [1, shade(dark, -0.8)]]) })
  for (let i = 0; i < 9; i++) {
    const angle = ((i + 0.5) / 9 - 0.5) * 2.4
    const y = crown.y + 93 + (Math.sin(angle) / Math.sin(1.2)) * 80
    pen.draw(roundRect({ x: 1016, y: y - 3, width: 36, height: 6 * Math.cos(angle) + 1 }, 2), { fill: pen.linear([1016, 0], [1052, 0], [[0, '#000000', 0], [0.2, '#000000', 0.8], [0.8, '#000000', 0.85], [1, shade(dark, 0.4), 0.7]]), opacity: 0.9 })
  }
  pen.draw(roundRect(crown, [30, 22, 22, 30]), { stroke: '#000000', width: 3, opacity: 0.75 })

  const outline = smoothRect(box, 312)
  if (jet) pen.draw(outline, { fill: '#060607' })
  else bevel(pen, { shape: smoothRects(box, 312), depth: 34, color, profile: POLISHED, span: [top, bottom], corner: 420, steps: 18, lift: 0.1, drop: 0.2 })
  pen.draw(outline, { stroke: '#000000', width: 6, opacity: jet ? 1 : 0.35, clip: outline })
  const middle = (top + bottom) / 2
  if (jet) {
    // Light that runs along both sides of a mirror finish.
    const side = smoothRect(inset(box, 11), 301)
    const along: Stop[] = [[0.1, '#ffffff', 0], [0.17, '#ffffff', 0.72], [0.3, '#ffffff', 0.34], [0.5, '#ffffff', 0.44], [0.72, '#ffffff', 0.32], [0.84, '#ffffff', 0.6], [0.92, '#ffffff', 0]]
    for (const [x, width] of [[-10, 120], [890, 120]]) pen.draw(side, { stroke: pen.linear([0, top], [0, bottom], along), width: 11, blur: 1.6, clip: roundRect({ x, y: top, width, height: box.height }, 0) })
  }

  // Domed glass, with the reflections of the lights above and below.
  const glass = smoothRect(inset(box, jet ? 24 : 34), jet ? 288 : 278)
  pen.draw(glass, { fill: '#030303' })
  const glow = (y: number, r: number, squash: number, strength: number) => pen.draw(glass, { fill: pen.radial([500, y], r, [[0, '#8d888f', strength], [0.55, '#6f6a70', strength * 0.8], [0.82, '#4c494d', strength * 0.45], [1, '#2a282b', 0]], squash) })
  glow(top + 20, 440, 0.26, 0.9)
  glow(bottom - 18, 420, 0.2, 0.55)
  if (jet) {
    const cap = smoothRect(inset(box, 12), 300)
    const across = (strength: number): Stop[] => [[0, '#ffffff', 0], [0.17, '#ffffff', strength], [0.5, '#ffffff', strength], [0.83, '#ffffff', strength], [1, '#ffffff', 0]]
    pen.draw(cap, { stroke: pen.linear([110, 0], [890, 0], across(0.86)), width: 15, clip: roundRect({ x: 0, y: top, width: 1000, height: 96 }, 0) })
    pen.draw(cap, { stroke: pen.linear([130, 0], [870, 0], across(0.5)), width: 12, clip: roundRect({ x: 0, y: bottom - 80, width: 1000, height: 80 }, 0) })
  }
  pen.draw(glass, { stroke: '#000000', width: 4 })
  pen.draw(path`M994 ${middle + 80}Q1003 ${middle + 86} 1003 ${middle + 110}V${middle + 250}Q1003 ${middle + 274} 994 ${middle + 280}Z`, { fill: jet ? '#3a3a3d' : shade(bodyTone(color), -0.3) })
}

// ─── Round watches ──────────────────────────────────────────────────────────

function drawPixel(pen: Pen, look: Look, height: number, cy: number) {
  const metal = bodyTone(look.color)
  for (const y of [(v: number) => v, flipped(height)]) {
    const outline = path`M258 ${y(62)}Q258 ${y(30)} 290 ${y(21)}Q500 ${y(-18)} 712 ${y(21)}Q744 ${y(30)} 744 ${y(62)}V${y(120)}C746 ${y(230)} 776 ${y(320)} 830 ${y(cy - 340)}L700 ${y(cy - 200)}H300L172 ${y(cy - 340)}C226 ${y(320)} 256 ${y(230)} 258 ${y(120)}Z`
    pen.draw(outline, { fill: look.band })
    pen.draw(outline, { fill: pen.linear([170, 0], [830, 0], [[0, '#000000', 0.2], [0.14, '#000000', 0.05], [0.3, '#ffffff', 0.32], [0.52, '#ffffff', 0.14], [0.74, '#000000', 0.1], [0.88, '#000000', 0.26], [1, '#000000', 0.34]]) })
    pen.draw(outline, { fill: pen.linear([0, y(0)], [0, y(cy - 400)], [[0, '#ffffff', 0.2], [0.25, '#ffffff', 0.04], [0.7, '#000000', 0], [1, '#000000', 0.34]]) })
    pen.draw(outline, { stroke: '#000000', width: 3, opacity: 0.12, clip: outline })
  }
  // Crown on the right, and the marks of the buttons at its sides.
  const crown: Box = { x: 1006, y: cy - 78, width: 54, height: 156 }
  pen.draw(roundRect({ x: 985, y: cy - 46, width: 34, height: 92 }, 4), { fill: shade(metal, -0.7) })
  pen.draw(roundRect(crown, [14, 20, 20, 14]), { fill: pen.linear([0, crown.y], [0, crown.y + crown.height], [[0, shade(metal, -0.7)], [0.18, shade(metal, 0.3)], [0.45, shade(metal, 0.5)], [0.75, shade(metal, -0.1)], [1, shade(metal, -0.8)]]) })
  for (let i = 0; i < 13; i++) {
    const angle = ((i + 0.5) / 13 - 0.5) * 2.6
    pen.draw(roundRect({ x: 1008, y: cy + (Math.sin(angle) / Math.sin(1.3)) * 72 - 2, width: 50, height: 4 * Math.cos(angle) + 0.8 }, 1), { fill: '#000000', opacity: 0.55 })
  }
  for (const angle of [-0.37, -0.75]) pen.draw(circle(500 + 503 * Math.cos(angle), cy + 503 * Math.sin(angle), 9, 12), { fill: '#141416' })

  bevel(pen, { shape: (inwards) => circle(500, cy, 500 - inwards), depth: 14, color: look.color, profile: POLISHED, span: [cy - 500, cy + 500], corner: 400, steps: 8 })
  const glass = circle(500, cy, 489)
  pen.draw(glass, { fill: '#030303' })
  // The glass is a dome: it catches the light all along its edge.
  for (const [r, width, opacity] of [[474, 26, 0.09], [478, 12, 0.12], [483, 4, 0.2]]) pen.draw(circle(500, cy, r), { stroke: pen.linear([180, cy - 440], [760, cy + 440], [[0, '#ffffff', 1], [0.45, '#ffffff', 0.25], [0.7, '#ffffff', 0.1], [1, '#ffffff', 0.6]]), width, opacity, blur: width / 6 })
  pen.draw(circle(500, cy, 446), { stroke: pen.linear([260, 0], [740, 0], [[0, '#ffffff', 0], [0.5, '#ffffff', 1], [1, '#ffffff', 0]]), width: 26, opacity: 0.13, blur: 7, clip: roundRect({ x: 0, y: cy - 480, width: 1000, height: 160 }, 0) })
  pen.draw(glass, { stroke: '#000000', width: 4 })
}

function drawGalaxy(pen: Pen, look: Look, height: number, cy: number) {
  const metal = bodyTone(look.color)
  const case_: Box = { x: 0, y: cy - 526, width: 1000, height: 1052 }
  for (const y of [(v: number) => v, flipped(height)]) {
    const outline = path`M253 ${y(20)}Q254 ${y(11)} 266 ${y(9)}Q350 ${y(-1)} 416 ${y(1)}C460 ${y(4)} 470 ${y(13)} 500 ${y(13)}C530 ${y(13)} 540 ${y(4)} 584 ${y(1)}Q650 ${y(-1)} 734 ${y(9)}Q746 ${y(11)} 747 ${y(20)}L749 ${y(160)}C752 ${y(255)} 790 ${y(310)} 830 ${y(356)}L700 ${y(cy - 300)}H300L170 ${y(356)}C210 ${y(310)} 248 ${y(255)} 251 ${y(160)}Z`
    pen.draw(outline, { fill: pen.linear([0, y(0)], [0, y(356)], [[0, shade(look.band, -0.28)], [0.05, shade(look.band, -0.04)], [0.28, shade(look.band, 0.1)], [0.6, shade(look.band, -0.1)], [0.82, shade(look.band, -0.32)], [1, shade(look.band, -0.6)]]) })
    // Groove in the middle, between two raised panels, that fades before the case.
    const fading = (color: string, strength: number) => pen.linear([0, y(0)], [0, y(250)], [[0, color, strength * 0.7], [0.2, color, strength], [0.55, color, strength * 0.8], [1, color, 0]])
    pen.draw(path`M418 ${y(0)}H582V${y(250)}H418Z`, { fill: fading('#000000', 0.08), clip: outline })
    for (const wide of [48, 40, 33, 27, 21, 16, 11, 6]) for (const [x, side] of [[418, 1], [582, -1]]) pen.draw(path`M${x} ${y(0)}H${x + side * wide}V${y(250)}H${x}Z`, { fill: fading('#000000', 0.04), clip: outline })
    for (const x of [412, 588]) pen.draw(path`M${x} ${y(6)}V${y(220)}`, { stroke: fading('#ffffff', 0.36), width: 5, clip: outline })
    pen.draw(outline, { fill: pen.linear([240, 0], [760, 0], [[0, '#000000', 0.4], [0.03, '#ffffff', 0.12], [0.08, '#000000', 0.02], [0.92, '#000000', 0.02], [0.97, '#ffffff', 0.12], [1, '#000000', 0.4]]) })
  }
  // Two buttons, one above the middle and its mirror image below.
  for (const way of [1, -1]) {
    const at = (value: number) => cy + way * value
    pen.draw(path`M948 ${at(-307)}C982 ${at(-288)} 1004 ${at(-200)} 1004 ${at(-128)}Q1004 ${at(-108)} 988 ${at(-106)}H930V${at(-307)}Z`, { fill: pen.linear([940, 0], [1004, 0], [[0, shade(metal, -0.8)], [0.7, shade(metal, -0.5)], [0.9, shade(metal, 0.1)], [1, shade(metal, -0.6)]]) })
  }
  // Cushion with a polished edge and a brushed ring.
  bevel(pen, { shape: smoothRects(case_, 312), depth: 17, color: look.color, profile: [[0, -0.75], [0.2, -0.3], [0.42, 0.75], [0.58, 0.6], [0.72, -0.5], [0.85, -0.2], [1, 0]], span: [case_.y, case_.y + case_.height], corner: 420, steps: 12, lift: 0.1 })
  const face = smoothRect(inset(case_, 16), 296)
  pen.draw(face, { fill: pen.linear([0, case_.y], [1000, case_.y + case_.height], [[0, shade(metal, 0.18)], [0.18, shade(metal, 0.34)], [0.32, shade(metal, -0.08)], [0.5, shade(metal, 0.12)], [0.68, shade(metal, -0.08)], [0.82, shade(metal, 0.34)], [1, shade(metal, 0.1)]]) })
  const glass = circle(500, cy, 488)
  pen.draw(circle(500, cy, 494), { stroke: '#000000', width: 10, opacity: 0.35, blur: 4, clip: face })
  pen.draw(glass, { fill: '#020202' })
  for (const [r, width, opacity] of [[482, 7, 0.09], [472, 2, 0.12], [465, 6, 0.05]]) pen.draw(circle(500, cy, r), { stroke: '#ffffff', width, opacity })
}

// ─── Which is which ─────────────────────────────────────────────────────────

type WatchSpec = {
  height: number
  /** Screen inside the case. */
  screen: Box
  radius: number
  round?: boolean
  draw: (pen: Pen, look: Look, height: number, id: string) => void
}

const ULTRA: Box = { x: 0, y: 265, width: 1000, height: 1173 }
const SERIES: Box = { x: 0, y: 279, width: 1000, height: 1158 }

const SPECS: Record<string, (aspect: number) => WatchSpec> = {
  'watch-ultra': (aspect) => {
    const screen: Box = { x: 106, y: ULTRA.y + 103, width: 788, height: 788 / aspect }
    const case_ = { ...ULTRA, height: screen.height + 206 }
    const height = case_.y * 2 + case_.height
    return { height, screen, radius: 238, draw: (pen, look, h) => drawUltra(pen, look, case_, h) }
  },
  'watch-10': (aspect) => {
    const screen: Box = { x: 77, y: SERIES.y + 73, width: 846, height: 846 / aspect }
    const case_ = { ...SERIES, height: screen.height + 146 }
    const height = case_.y * 2 + case_.height
    return { height, screen, radius: 262, draw: (pen, look, h, id) => drawSeries(pen, look, case_, h, id === 'black') }
  },
  'pixel-watch-5': () => ({ height: 1624, screen: { x: 92, y: 404, width: 816, height: 816 }, radius: 408, round: true, draw: (pen, look, h) => drawPixel(pen, look, h, 812) }),
  'galaxy-watch-9': () => ({ height: 1625, screen: { x: 72, y: 384.5, width: 856, height: 856 }, radius: 428, round: true, draw: (pen, look, h) => drawGalaxy(pen, look, h, 812.5) }),
}

const MARGIN = 64

export function watchBody(id: string, aspect: number): Body | null {
  const spec = SPECS[id.replace(/^(watch-10)-\d+$/, '$1')]?.(aspect)
  if (!spec) return null
  const { height, screen, radius } = spec
  return {
    height,
    screen,
    radius: [radius, radius],
    hole: spec.round ? circle(screen.x + radius, screen.y + radius, radius) : smoothRect(screen, radius),
    margin: MARGIN,
    draw: (pen, { id: variant, color, band = color }) => spec.draw(pen, { color, band }, height, variant),
  }
}
