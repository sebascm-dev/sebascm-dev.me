// Medidas de los aparatos, giros y curvas. Lo usan el plan (en Node) y el montaje (en el navegador).
export const DIM = {
  móvil: { w: 390, h: 844, top: 54, r: 55, bezel: 12, deep: 48 },
  ordenador: { w: 1440, h: 904, top: 44, r: 18, bezel: 0, deep: 18 },
}
export const LENS = 2400
const rad = Math.PI / 180
/** El mismo orden que CSS: rotateX · rotateY · rotateZ. */
export function rotate({ x, y, z = 0 }, { rx, ry, rz }) {
  let c = Math.cos(rz * rad), s = Math.sin(rz * rad)
  ;[x, y] = [x * c - y * s, x * s + y * c]
  c = Math.cos(ry * rad); s = Math.sin(ry * rad)
  ;[x, z] = [x * c + z * s, -x * s + z * c]
  c = Math.cos(rx * rad); s = Math.sin(rx * rad)
  ;[y, z] = [y * c - z * s, y * s + z * c]
  return { x, y, z }
}
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a, b, k) => a + (b - a) * k
export const smooth = (k) => { const x = clamp(k); return x * x * (3 - 2 * x) }
/** Curva de Bézier como las de CSS. */
export const bezier = (x1, y1, x2, y2) => (k) => {
  const x = clamp(k)
  if (x === 0 || x === 1) return x
  let a = 0, z = 1, t = x
  const at = (p, q, u) => 3 * (1 - u) ** 2 * u * p + 3 * (1 - u) * u * u * q + u ** 3
  for (let i = 0; i < 22; i++) { if (at(x1, x2, t) < x) a = t; else z = t; t = (a + z) / 2 }
  return at(y1, y2, t)
}
export const EASE = {
  linear: clamp,
  land: bezier(0.12, 0.9, 0.2, 1), // llega rápido y se posa
  glide: bezier(0.62, 0.02, 0.12, 1), // arranca, cruza deprisa y frena
  vuelo: bezier(0.5, 0, 0.1, 1),
  salida: bezier(0.7, 0, 0.9, 0.4),
}
/** Muelle con un solo rebote. */
export const pop = (k) => { const x = clamp(k); return x === 1 ? 1 : 1 - Math.exp(-6.4 * x) * Math.cos(7.6 * x) }

const PARTS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's']
/** Postura en el cuadro f: cada clave parte de donde estuviera la anterior, aunque no hubiera acabado. */
export function poseAt(keys, f, rest = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 }) {
  let now = keys[0]?.pose ?? rest
  for (const key of keys) {
    if (f < key.f) break
    const e = EASE[key.ease ?? 'glide']((f - key.f) / key.dur), to = key.pose ?? key
    const next = {}
    for (const p of PARTS) next[p] = p === 's' ? Math.exp(mix(Math.log(now.s ?? 1), Math.log(to.s ?? 1), e)) : mix(now[p] ?? 0, to[p] ?? 0, e)
    now = next
  }
  return now
}
