// Coordenadas en píxeles de arte. La ruta sale del nido, gira junto a las flores y regresa.
const nestX = 15
const nestY = 35
const radius = 9
const turn = Math.PI * radius
const rest = 24
const tau = Math.PI * 2

export function trailPoint(width: number, distance: number) {
  const run = width - nestX - 25
  const returning = distance > run + turn
  const straight = returning ? 2 * run + turn - distance : distance
  const t = Math.max(0, Math.min(1, straight / run))
  const lane = Math.min(1, (t * run) / 22)
  const y = nestY - 13 * t - 5 * Math.sin(t * tau * 1.5) * Math.sin(t * Math.PI)
  if (distance > run && !returning) {
    const angle = (distance - run) / radius
    return { x: nestX + run + radius * Math.sin(angle), y: y + radius * Math.cos(angle) }
  }
  return { x: nestX + run * t, y: y + (returning ? -1 : 1) * radius * lane }
}

const nest = [
  '..........usssuu.......',
  '.......ushhssshhsu.....',
  '.....uhpsuhhhsssssuu...',
  '....shhssuuutttuhshsu..',
  '...usshsutttttttuushsu.',
  '..uhhsuttxxxxxxxttussu.',
  '..ussutxxxxxxxxxxtuuhsu',
  '.uhsutxxxxxxxxxxxxtussu',
  '.ussutxxxxxxxxxxxxtuhsu',
  '.suhsutxxxxxxxxxxtshssu',
  '..ussuutxxxxxxxxtuhhsuu',
  '..usshuuttxxxxutsshsut.',
  '...uuhhssuuuusshhssuut.',
  '....tussphshhhssuustt..',
  '......tuussssussttt....',
  '........ttuuutt........',
]
const earth: Record<string, string> = {
  x: '#100f11',
  t: '#30211f',
  u: '#593627',
  s: '#936040',
  h: '#bc8850',
  p: '#ebbc74',
}

export function drawTrail(ctx: CanvasRenderingContext2D, time: number) {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  const pixel = (x: number, y: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
  }
  nest.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] !== '.') pixel(nestX + i - 11, nestY + j - 8, earth[row[i]])
  })
  for (const [x, y] of [
    [2, 35],
    [6, 42],
    [10, 25],
    [19, 45],
    [25, 28],
    [28, 39],
    [23, 43],
  ]) {
    pixel(x, y, earth.s)
    pixel(x + 1, y + 1, earth.t)
  }

  const run = width - nestX - 25
  const circuit = 2 * run + turn
  const cycle = circuit + rest
  const total = width < 205 ? 5 : width < 270 ? 7 : 9
  for (let i = 0; i < total; i++) {
    // Cada paso depende del espacio recorrido. Las pausas breves frenan también las patas.
    const phase = i * 2.39
    const travel = time * 17 + 3.2 * Math.sin(time * 2.7 + phase) + 1.2 * Math.sin(time * 4.8 + phase * 2)
    const distance = (travel + (cycle * (i + 0.35 + 0.15 * Math.sin(phase))) / total) % cycle
    if (distance <= 0 || distance >= circuit) continue
    const point = trailPoint(width, distance)
    const before = trailPoint(width, distance - 2)
    const after = trailPoint(width, distance + 2)
    const step = (distance * tau) / 5.5
    const heading = Math.atan2(after.y - before.y, after.x - before.x) + 0.05 * Math.sin(step)
    const scale = Math.min(1, distance / 9, (circuit - distance) / 9)
    const cos = Math.cos(heading) * scale,
      sin = Math.sin(heading) * scale
    const ink = (x: number, y: number, color: string) =>
      pixel(point.x + x * cos - y * sin, point.y + x * sin + y * cos, color)
    const line = (x: number, y: number, u: number, v: number, color: string) => {
      const n = Math.ceil(Math.hypot(u - x, v - y))
      for (let j = 0; j <= n; j++) ink(x + ((u - x) * j) / n, y + ((v - y) * j) / n, color)
    }
    // Tres pares de patas, apoyos alternos y antenas que exploran por delante.
    for (const side of [-1, 1]) {
      for (const pair of [-1, 0, 1]) {
        const swing = side * (pair === 0 ? -1 : 1) * Math.sin(step)
        const knee = 2.6 * pair + 0.6 * swing
        line(pair, 0, knee, side * 3, '#9b5031')
        line(knee, side * 3, 3.8 * pair + 1.35 * swing, side * (5 + 0.5 * pair), '#6b3526')
      }
      const feel = side * (3.6 + Math.sin(7 * time + phase + side) * 0.9)
      line(5, side, 7, feel, '#c27a42')
      line(7, feel, 9, 0.78 * feel, '#915135')
    }
    // Luz fija arriba a la izquierda, incluso cuando la hormiga gira.
    const segment = (offset: number, r: number, palette: string[]) => {
      const cx = point.x + offset * cos,
        cy = point.y + offset * sin
      const size = r * scale
      for (let y = Math.ceil(cy - size); y <= cy + size; y++) {
        for (let x = Math.ceil(cx - size); x <= cx + size; x++) {
          const dx = (x - cx) / size,
            dy = (y - cy) / size
          const d = dx * dx + dy * dy
          if (d > 1) continue
          const shade = d > 0.78 ? 0 : dx + dy < -0.65 ? 3 : dx + dy < 0.14 ? 2 : 1
          pixel(x, y, palette[shade])
        }
      }
    }
    line(-5, 0, 5, 0, '#9d4024')
    segment(-4.2, 3.1, ['#21151b', '#52242a', '#8e3828', '#cd6936'])
    segment(0, 1.9, ['#371720', '#802e1e', '#c65929', '#eb9143'])
    segment(4, 2.4, ['#21151b', '#6d241e', '#ac4021', '#ee8642'])
    if (i % 3 !== 0 && distance > run + turn * 0.46) {
      const tilt = 0.35 * Math.sin(step * 0.5)
      const length = Math.min(1, (distance - run - turn * 0.46) / 4)
      for (let j = 0; j < 8 * length; j++) {
        const spread = Math.min(j, 2, 7 - j)
        const y = j * (tilt - 0.55)
        for (let k = -spread; k <= spread; k++)
          ink(6 + j, y + k, k === 0 ? '#d0de69' : k < 0 ? '#93bb45' : '#57863d')
      }
    }
  }
}
