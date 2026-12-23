// El viento de la escena. Siempre corre una brisa floja y, de vez en cuando, una ráfaga: un frente que
// avanza a favor del viento y que la hierba acusa como un muelle, es decir, se tumba de golpe, vibra
// mientras dura y al soltarla se pasa de largo antes de quedarse quieta. Módulo puro (sin DOM ni WebGL).
// Las posiciones van en píxeles CSS relativos al Hero. `u` se mide a favor del viento y `v`, de través.

import type { GroundBox } from './ground'

type Random = () => number

/** Hacia dónde sopla: a la derecha y un poco hacia abajo, como corren las nubes */
export const WIND = { x: 0.985, y: 0.174 }

export const downwind = (x: number, y: number) => x * WIND.x + y * WIND.y
export const crosswind = (x: number, y: number) => y * WIND.x - x * WIND.y

export interface Gust {
  /** Tramo que recorre el frente, en `u` */
  from: number
  to: number
  /** Centro y medio ancho de la franja que barre, en `v` */
  lane: number
  half: number
  /** Píxeles por segundo */
  speed: number
  /** De 0 a 1 */
  strength: number
  /** Segundos */
  born: number
  seed: number
}

/** Ráfagas que caben a la vez: es lo que reserva el shader */
export const MAX_GUSTS = 4
/** Segundos que tarda la hierba en quedarse quieta cuando ya ha pasado el frente */
export const SETTLE = 3.4
/** Largo de las puntas del recorrido en las que la ráfaga nace y se apaga */
export const RAMP = { start: 150, end: 260 }

const between = (random: Random, min: number, max: number) => min + random() * (max - min)
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
const smoothstep = (low: number, high: number, value: number) => {
  const t = clamp((value - low) / (high - low), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Segundos entre una ráfaga y la siguiente; a veces vienen dos seguidas */
export const nextGustDelay = (random: Random) => (random() < 0.25 ? between(random, 0.6, 1.3) : between(random, 3, 6.5))

/** Una ráfaga que pasa por lo que se ve: unas cruzan media escena y otras son un soplo en un rincón */
export function planGust(view: GroundBox, now: number, random: Random): Gust {
  const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [view.left + view.width * x, view.top + view.height * y])
  const us = corners.map(([x, y]) => downwind(x, y))
  const [near, far] = [Math.min(...us), Math.max(...us)]
  const scale = clamp(view.width / 1300, 0.5, 1)
  const wide = random() < 0.45
  const run = wide ? (far - near) * between(random, 0.75, 1.1) : between(random, 420, 760) * scale
  const middle = near + (far - near) * (wide ? 0.5 : between(random, 0.2, 0.8))
  const y = view.top + view.height * between(random, 0.12, 0.88)
  return {
    from: middle - run / 2 - RAMP.start,
    to: middle + run / 2 + RAMP.end,
    lane: crosswind(middle * WIND.x, y),
    half: (wide ? between(random, 220, 330) : between(random, 140, 210)) * Math.max(0.6, scale),
    speed: between(random, 250, 350) * (0.45 + scale * 0.55),
    strength: wide ? between(random, 0.9, 1) : between(random, 0.8, 0.95),
    born: now,
    seed: Math.floor(random() * 97),
  }
}

export const frontAt = (gust: Gust, now: number) => gust.from + gust.speed * (now - gust.born)
export const isGustOver = (gust: Gust, now: number) => frontAt(gust, now) > gust.to + gust.speed * SETTLE

/** Cuánto le toca de la ráfaga a un punto, sin contar cuándo (0..1) */
export function gustReach(gust: Gust, x: number, y: number): number {
  const u = downwind(x, y)
  const side = Math.abs(crosswind(x, y) - gust.lane) / gust.half
  return (
    gust.strength *
    (1 - smoothstep(0.45, 1, side)) *
    smoothstep(gust.from, gust.from + RAMP.start, u) *
    (1 - smoothstep(gust.to - RAMP.end, gust.to, u))
  )
}

/** Instante en el que el frente llega a un punto */
export const gustArrival = (gust: Gust, x: number, y: number) => gust.born + (downwind(x, y) - gust.from) / gust.speed

/**
 * Cómo responde la hierba `t` segundos después de que le llegue el frente: 1 es tumbada del todo y un
 * valor negativo, vencida a contraviento por el rebote. El shader lleva la misma cuenta (WIND_GLSL).
 */
export function springBack(t: number): number {
  if (t <= 0) return 0
  const hold = 0.92 * smoothstep(0, 0.22, t) * Math.exp(-((t / 1.2) ** 4))
  const flutter = Math.sin(t * 13 - 1) * 0.2 * smoothstep(0.12, 0.35, t) * Math.exp(-((t / 1.2) ** 4))
  const rebound = -Math.cos((t - 1.75) * 5) * 0.32 * smoothstep(1.2, 1.65, t) * Math.exp(-(t - 1.2) * 1.6)
  return hold + flutter + rebound
}

/** El mismo viento para el shader, en píxeles de arte. Espera `uTime` y `uGusts` ya declarados */
export const WIND_GLSL = `
const vec2 WIND = vec2(${WIND.x}, ${WIND.y});

float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
    mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float springBack(float t) {
  if (t <= 0.0) return 0.0;
  float hold = 0.92 * smoothstep(0.0, 0.22, t) * exp(-pow(t / 1.2, 4.0));
  float flutter = sin(t * 13.0 - 1.0) * 0.2 * smoothstep(0.12, 0.35, t) * exp(-pow(t / 1.2, 4.0));
  float rebound = -cos((t - 1.75) * 5.0) * 0.32 * smoothstep(1.2, 1.65, t) * exp(-(t - 1.2) * 1.6);
  return hold + flutter + rebound;
}

// Cuánto se vence la hierba en un punto. own (0..1) es el azar de cada mata: no van todas a la vez
float windAt(vec2 p, float own) {
  float u = dot(p, WIND);
  float v = p.y * WIND.x - p.x * WIND.y;
  // Brisa: manchas grandes y lentas que ondulan, y un temblor propio de cada mata
  float swell = noise(vec2(u * 0.021 - uTime * 0.62, v * 0.034));
  float lean = 0.03 + 0.3 * smoothstep(0.42, 0.86, swell) + 0.05 * sin(uTime * (1.7 + own * 1.8) + own * 40.0);
  for (int i = 0; i < ${MAX_GUSTS}; i++) {
    vec4 path = uGusts[i * 2];      // frente, principio, final, velocidad
    vec4 lane = uGusts[i * 2 + 1];  // centro, medio ancho, fuerza, semilla
    // Lejos de la ráfaga no se hace ni una cuenta más
    if (lane.z <= 0.0 || path.x - u < -30.0 || path.x - u > path.w * ${SETTLE.toFixed(1)} + 30.0 || abs(v - lane.x) > lane.y * 1.4) continue;
    // Frente deshilachado: unas lenguas se adelantan y otras se quedan atrás
    float ragged = (noise(vec2(v * 0.045 + lane.w, u * 0.012)) - 0.5) * 44.0 + (noise(vec2(v * 0.17, u * 0.05 + lane.w)) - 0.5) * 14.0;
    float t = (path.x - u + ragged) / path.w - own * 0.12;
    if (t <= 0.0 || t > ${SETTLE.toFixed(1)}) continue;
    float side = abs(v - lane.x + (noise(vec2(u * 0.02, lane.w)) - 0.5) * lane.y * 0.7) / lane.y;
    float amount = lane.z * (1.0 - smoothstep(0.4, 1.0, side))
      * smoothstep(path.y, path.y + ${(RAMP.start / 2).toFixed(1)}, u) * (1.0 - smoothstep(path.z - ${(RAMP.end / 2).toFixed(1)}, path.z, u))
      * (0.7 + 0.45 * noise(p * 0.055 + lane.w));
    // La brisa se calla mientras manda la ráfaga
    lean = lean * (1.0 - amount * smoothstep(0.0, 0.2, t) * (1.0 - smoothstep(1.8, 2.8, t))) + amount * springBack(t);
  }
  return clamp(lean, -0.4, 1.15);
}
`
