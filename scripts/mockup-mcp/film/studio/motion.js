// Curvas y estados. Todo sale del instante: el mismo cuadro da siempre la misma imagen.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a, b, k) => a + (b - a) * k
export const smooth = (k) => { const x = clamp(k); return x * x * x * (x * (x * 6 - 15) + 10) }
export const out = (k) => 1 - (1 - clamp(k)) ** 4
/** Muelle con un rebote corto, para lo que «aterriza». */
export const pop = (k) => { const x = clamp(k); return x === 1 ? 1 : 1 - Math.exp(-6.2 * x) * Math.cos(8.2 * x) }
/** Aparece, se queda y se va. */
export const window01 = (t, from, seconds, fade = 0.3) => Math.min(smooth((t - from) / fade), smooth((from + seconds - t) / fade))

// La misma curva que sigue el ratón de verdad durante la grabación.
export function mouseAt(events, start, t) {
  let at = start
  for (const e of events) {
    if (e.type !== 'move' || t < e.t) continue
    const k = clamp((t - e.t) / e.dur), s = smooth(k), dx = e.z.x - e.a.x, dy = e.z.y - e.a.y, bow = Math.sin(Math.PI * s) * 0.07
    at = { x: e.a.x + dx * s - dy * bow, y: e.a.y + dy * s + dx * bow }
  }
  return at
}

/** Centro y aumento de la cámara, en píxeles de la página. `seen` es lo que cabe en el lienzo sin aumento. */
export function cameraAt(events, size, seen, t, initial) {
  const rest = { x: size.width / 2, y: size.height / 2, z: 1 }
  let now = initial ?? rest
  for (const e of events) {
    if (e.type !== 'camera' || t < e.t) continue
    let goal = rest
    if (e.box) {
      const air = 70
      const z = e.zoom ?? clamp(Math.min(seen.width / (e.box.w + air * 2), seen.height / (e.box.h + air * 2)), 1, 2)
      // Sin hueco a los lados. Abajo se deja el sitio de los subtítulos si lo que importa está al final.
      const keep = (c, whole, part, under = 0) => {
        const half = part / z / 2
        return whole <= half * 2 ? whole / 2 : clamp(c, half, whole - half + under / z)
      }
      goal = { z, x: keep(e.box.x + e.box.w / 2, size.width, seen.width), y: keep(e.box.y + e.box.h / 2, size.height, seen.height, seen.height * 0.14) }
    }
    const k = smooth((t - e.t) / (e.dur ?? 1.25))
    now = { x: mix(now.x, goal.x, k), y: mix(now.y, goal.y, k), z: Math.exp(mix(Math.log(now.z), Math.log(goal.z), k)) }
  }
  return now
}
