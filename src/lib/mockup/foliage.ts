// Plant silhouettes for the shadow scene, drawn as SVG on a 400×400 board that
// covers the canvas. Leaves are real outlines rather than blobs, so they still
// read as plants once the canvas blurs them.

type Random = () => number

const n = (value: number) => Math.round(value * 10) / 10
const rad = (degrees: number) => (degrees * Math.PI) / 180

/** Overlapping leaves share one alpha: the group is flattened before fading. */
const board = (shapes: string, alpha: number) =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400' preserveAspectRatio='xMidYMid slice'><g opacity='${alpha}' fill='black' stroke='black' stroke-width='0'>${shapes}</g></svg>`

/** A pointed leaf from (x, y) along `angle`; `width` is its half width. */
function leaf(x: number, y: number, angle: number, length: number, width: number): string {
  const [cos, sin] = [Math.cos(rad(angle)), Math.sin(rad(angle))]
  const at = (along: number, across: number) => `${n(x + along * cos - across * sin)} ${n(y + along * sin + across * cos)}`
  return `M${at(0, 0)}C${at(length * 0.25, width * 1.3)} ${at(length * 0.65, width)} ${at(length, 0)}C${at(length * 0.65, -width)} ${at(length * 0.25, -width * 1.3)} ${at(0, 0)}Z`
}

/** Walks a gently bending stem and calls back at every step along it. */
function walk(x: number, y: number, angle: number, length: number, bend: number, steps: number, visit: (x: number, y: number, angle: number, t: number, i: number) => void) {
  let path = `M${n(x)} ${n(y)}`
  for (let i = 1; i <= steps; i++) {
    const heading = angle + (bend * i) / steps
    x += (Math.cos(rad(heading)) * length) / steps
    y += (Math.sin(rad(heading)) * length) / steps
    path += `L${n(x)} ${n(y)}`
    visit(x, y, heading, i / steps, i)
  }
  return path
}

const stroke = (path: string, width: number) => `<path d='${path}' fill='none' stroke-width='${width}' stroke-linecap='round'/>`

/** A twig with alternating leaves. */
function twig(next: Random, x: number, y: number, angle: number, length: number, size: number, bend = 20): string {
  let leaves = ''
  const steps = Math.max(5, Math.round(length / (size * 0.42)))
  const stem = walk(x, y, angle, length, bend, steps, (px, py, heading, t, i) => {
    const side = i % 2 ? 1 : -1
    const scale = (1.05 - t * 0.4) * (0.85 + next() * 0.3)
    leaves += leaf(px, py, heading + side * (38 + next() * 22), size * scale, size * 0.2 * scale)
    if (i === steps) leaves += leaf(px, py, heading, size * 0.8, size * 0.16)
  })
  return stroke(stem, 1.6) + `<path d='${leaves}'/>`
}

/** A palm frond: thin leaflets on both sides of an arching rib. */
function frond(next: Random, x: number, y: number, angle: number, length: number, bend: number): string {
  let leaflets = ''
  const rib = walk(x, y, angle, length, bend, 30, (px, py, heading, t) => {
    // Longest a third of the way out, tapering towards the tip.
    const reach = length * 0.42 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.78)) * (0.9 + next() * 0.2)
    const spread = 62 - t * 38
    for (const side of [-1, 1]) leaflets += leaf(px, py, heading + side * (spread + next() * 6), reach, 2.6)
  })
  return stroke(rib, 2.2) + `<path d='${leaflets}'/>`
}

/** A monstera leaf: a heart outline cut by deep slits towards the midrib. */
function monstera(x: number, y: number, angle: number, size: number): string {
  const side = (s: 1 | -1) => {
    const lobes = 6
    let path = ''
    for (let i = 0; i < lobes; i++) {
      // Angle measured from the tip backwards; the heart bulges at the base.
      const from = 6 + (i * 150) / lobes
      const to = from + (150 / lobes) * 0.8
      const radius = (a: number) => size * (0.62 + 0.2 * Math.cos(rad(a * 1.6)) + 0.16 * Math.sin(rad(a)))
      const point = (a: number, r: number) => `${n(x + r * Math.cos(rad(angle + s * a)))} ${n(y + r * Math.sin(rad(angle + s * a)))}`
      const mid = (from + to) / 2
      path += `L${point(from, radius(from))}Q${point(mid, radius(mid) * 1.1)} ${point(to, radius(to))}L${point(to + 3, size * 0.26)}`
    }
    return `M${n(x)} ${n(y)}${path}Z`
  }
  const stalk = `M${n(x)} ${n(y)}L${n(x - Math.cos(rad(angle)) * size * 1.6)} ${n(y - Math.sin(rad(angle)) * size * 1.6)}`
  return `<path d='${side(1)}${side(-1)}'/>${stroke(stalk, 3)}`
}

export function leavesSvg(next: Random): string {
  return board(twig(next, -20, 250, -32, 250, 58) + twig(next, -30, 130, 8, 170, 50, 30) + twig(next, 420, 300, 200, 180, 52, 24), 0.5)
}

export function largeLeavesSvg(next: Random): string {
  return board(twig(next, 430, 90, 165, 300, 104, -26) + twig(next, -30, 330, -20, 220, 96, 18), 0.48)
}

export function palmSvg(next: Random): string {
  return board(frond(next, -30, 110, 12, 330, 38) + frond(next, -20, 60, -8, 300, 30) + frond(next, -40, 200, 34, 260, 26), 0.5)
}

export function palmCornerSvg(next: Random): string {
  return board(frond(next, 430, 330, 205, 340, 34) + frond(next, 420, 380, 228, 300, 30) + frond(next, 440, 250, 180, 260, -26), 0.5)
}

export function monsteraSvg(): string {
  return board(monstera(70, 130, 40, 118) + monstera(330, 90, 118, 96) + monstera(318, 300, 215, 124) + monstera(90, 320, -30, 84), 0.45)
}

export function foliageSvg(next: Random): string {
  const twigs = Array.from({ length: 9 }, (_, i) => {
    const angle = i * 40 + next() * 20
    const [x, y] = [200 + Math.cos(rad(angle)) * 235, 200 + Math.sin(rad(angle)) * 200]
    return twig(next, x, y, angle + 180 + (next() - 0.5) * 50, 110 + next() * 60, 38 + next() * 22, (next() - 0.5) * 50)
  })
  return board(twigs.join(''), 0.46)
}

export function branchSvg(next: Random): string {
  return board(twig(next, 80, -10, 66, 300, 40, -34) + twig(next, 190, 60, 20, 170, 34, 24) + twig(next, 300, -10, 100, 170, 36, 20), 0.5)
}

/** Four-pointed sparkles and fine dust, scattered so no grid shows through. */
export function glitterSvg(next: Random): string {
  const colours = ['white', 'rgb(255,240,205)', 'rgb(210,235,255)']
  let shapes = ''
  for (let i = 0; i < 260; i++) {
    const [x, y] = [n(next() * 400), n(next() * 400)]
    const colour = colours[Math.floor(next() * colours.length)]
    const alpha = n(0.3 + next() * 0.7)
    if (i % 9) {
      shapes += `<circle cx='${x}' cy='${y}' r='${Math.round((0.2 + next() * 0.45) * 100) / 100}' fill='${colour}' opacity='${alpha}'/>`
    } else {
      const r = n(1.6 + next() * 3.4)
      const c = Math.round(r * 9) / 100
      shapes += `<path d='M${x} ${n(y - r)}Q${n(x + c)} ${n(y - c)} ${n(x + r)} ${y}Q${n(x + c)} ${n(y + c)} ${x} ${n(y + r)}Q${n(x - c)} ${n(y + c)} ${n(x - r)} ${y}Q${n(x - c)} ${n(y - c)} ${x} ${n(y - r)}Z' fill='${colour}' opacity='${alpha}'/>`
    }
  }
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400' preserveAspectRatio='xMidYMid slice'>${shapes}</svg>`
}
