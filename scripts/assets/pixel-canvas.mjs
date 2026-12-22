/**
 * Utilidades comunes de los generadores de pixel-art de scripts/assets/.
 */
import sharp from "sharp";

export const parseHex = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Lienzo mínimo: una celda por píxel, con `null` (transparente) o [r, g, b]. */
export function createCanvas(width, height) {
  const cells = new Array(width * height).fill(null);
  const isInside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  return {
    width,
    height,
    get: (x, y) => (isInside(x, y) ? cells[y * width + x] : null),
    set: (x, y, color) => {
      if (isInside(x, y)) cells[y * width + x] = color;
    },
  };
}

/** Rodea la silueta con un contorno de 1 px por fuera (vecindad de 4). */
export function addOutline(canvas, color) {
  const border = [];
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (canvas.get(x, y)) continue;
      const touches =
        canvas.get(x - 1, y) || canvas.get(x + 1, y) || canvas.get(x, y - 1) || canvas.get(x, y + 1);
      if (touches) border.push([x, y]);
    }
  }
  for (const [x, y] of border) canvas.set(x, y, color);
}

/** Punto dentro de un polígono (regla par-impar). */
export function isInPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distancia de un punto a un segmento y avance (0..1) de su proyección. */
export function projectOnSegment(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return { t, distance: Math.hypot(x - ax - dx * t, y - ay - dy * t) };
}

/** Ruido determinista 0..1: el resultado es idéntico en cada ejecución. */
export function noise(x, y, seed = 0) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Ruido suave: interpola `noise` entre nodos separados `scale` píxeles. */
export function smoothNoise(x, y, scale, seed = 0) {
  const gx = Math.floor(x / scale);
  const gy = Math.floor(y / scale);
  const ease = (t) => t * t * (3 - 2 * t);
  const tx = ease(x / scale - gx);
  const ty = ease(y / scale - gy);
  const top = noise(gx, gy, seed) * (1 - tx) + noise(gx + 1, gy, seed) * tx;
  const bottom = noise(gx, gy + 1, seed) * (1 - tx) + noise(gx + 1, gy + 1, seed) * tx;
  return top * (1 - ty) + bottom * ty;
}

/** Generador pseudoaleatorio con semilla (mulberry32). */
export function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Traza una línea de 1 px; `colorAt(t)` recibe el avance 0..1. */
export function drawLine(canvas, [x0, y0], [x1, y1], colorAt) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const color = colorAt(t);
    if (color) canvas.set(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), color);
  }
}

/** Guarda un lienzo en webp sin pérdida; un color [r, g, b, a] lleva su propia alfa. */
export async function saveCanvas(canvas, target) {
  const { width, height } = canvas;
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = canvas.get(x, y);
      if (!color) continue;
      const [r, g, b, alpha = 255] = color;
      pixels.set([r, g, b, alpha], (y * width + x) * 4);
    }
  }
  await sharp(pixels, { raw: { width, height, channels: 4 } })
    .webp({ lossless: true, effort: 6 })
    .toFile(target);
}
