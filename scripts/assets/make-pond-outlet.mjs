/**
 * Abre un desagüe en la playa inferior derecha del estanque:
 *
 *   public/images/pond-outlet.webp      860×688, a partir de pond.webp
 *   public/images/pond-mask-outlet.png  430×344, a partir de pond-mask.png
 *
 * Uso: node scripts/assets/make-pond-outlet.mjs
 * (necesita river-rocks.webp, que genera make-scene-sprites.mjs)
 *
 * Se trabaja en píxeles de arte (4×4 px de pond.webp, 2×2 de la máscara). Solo
 * se repintan las celdas del desagüe: el resto sale tal cual del
 * original. Los originales no se tocan.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const IMAGES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../public/images",
);

const ART_WIDTH = 215;
const ART_HEIGHT = 172;
const POND_SCALE = 4;
const MASK_SCALE = 2;

// Geometría de la salida, en píxeles de arte.
const AXIS = 650 / POND_SCALE;
const HALF_WIDTH = 12.5; // 100 px de agua en el borde inferior
const MOUTH_TOP = 136; // primera fila que puede cambiar
const FADE_ROWS = 7; // 28 px de desvanecido

// Paleta del río del shader, del centro a la orilla.
const RIVER = [
  [37, 108, 117],
  [42, 125, 124],
  [52, 135, 133],
  [82, 164, 153],
];
const FOAM = [176, 222, 209];
const POND_FOAM = [222, 240, 230];
const WET_SAND = [128, 125, 92];
const POND_WET_SAND = [146, 112, 76];
const SAND = [199, 168, 115];
const SAND_DARK = [178, 139, 92];
const SHALLOW = [140, 172, 142]; // agua somera sobre la arena, como en la playa

// ------------------------------------------------------------ Utilidades ---

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const smoothstep = (from, to, value) => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a.map((channel, i) => Math.round(channel + (b[i] - channel) * t));

/** Ruido determinista 0..1: el resultado es idéntico en cada ejecución. */
function noise(x, y, seed = 0) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

const isWater = ([r, g, b, alpha]) => alpha > 200 && b > r + 25 && g > r + 25;
const isFoam = ([r, g, b, alpha]) => alpha > 200 && r > 195 && g > 215 && b > 200;
const isStone = ([r, g, b, alpha]) =>
  alpha > 200 && Math.max(r, g, b) - Math.min(r, g, b) < 24 && r < 165;

/** Semiancho del agua en la fila `y`; cada lado se abre hasta su orilla actual. */
function halfWidthAt(y, side) {
  if (side > 0) return HALF_WIDTH + 8.5 * clamp01((164 - y) / 20) ** 1.6;
  return HALF_WIDTH + 12 * clamp01((166 - y) / 14) ** 2;
}

/** Distancia horizontal a la orilla nueva: negativa dentro del agua. */
function bankDistance(x, y) {
  const dx = x + 0.5 - AXIS;
  return Math.abs(dx) - halfWidthAt(y, dx);
}

// ---------------------------------------------------------------- Imagen ---

async function buildPond() {
  const { data, info } = await sharp(path.join(IMAGES_DIR, "pond.webp"))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const output = Buffer.from(data);

  const cellAt = (x, y) => {
    const offset = ((y * POND_SCALE + 2) * info.width + x * POND_SCALE + 2) * 4;
    return [...data.subarray(offset, offset + 4)];
  };
  const paint = (x, y, color) => {
    if (x < 0 || x >= ART_WIDTH || y < 0 || y >= ART_HEIGHT) return;
    for (let row = 0; row < POND_SCALE; row++) {
      for (let column = 0; column < POND_SCALE; column++) {
        const offset = ((y * POND_SCALE + row) * info.width + x * POND_SCALE + column) * 4;
        output.set([...color, 255], offset);
      }
    }
  };

  /** Agua rodeada de agua: su bloque no arrastra restos de guijarros o arena. */
  const isOpenWater = (x, y) => {
    for (let ny = y - 1; ny <= y + 1; ny++) {
      for (let nx = x - 1; nx <= x + 1; nx++) if (!isWater(cellAt(nx, ny))) return false;
    }
    return true;
  };

  /** Fila de la espuma exterior original: separa la playa de dentro de la de fuera. */
  const shoreRow = (x) => {
    for (let y = ART_HEIGHT - 1; y > 134; y--) if (isFoam(cellAt(x, y))) return y;
    return ART_HEIGHT;
  };

  /** Agua del estanque que prolonga la columna hacia abajo, en espejo. */
  const extendPond = (x, y) => {
    let edge = y;
    while (edge > 100 && !isWater(cellAt(x, edge))) edge--;
    const mirrored = cellAt(x, Math.max(100, edge - 1 - ((y - edge) % 6)));
    return (isWater(mirrored) ? mirrored : [62, 150, 143]).slice(0, 3);
  };

  const riverColor = (x, y, dx, halfWidth) => {
    // Franjas quebradas por tramos verticales, como si las peinase la corriente.
    const wobble = (noise(x, Math.floor(y / 5), 1) - 0.5) * 0.09;
    const ratio = Math.abs(dx) / halfWidth + wobble;
    const band = ratio < 0.36 ? 0 : ratio < 0.62 ? 1 : ratio < 0.84 ? 2 : 3;
    // Vetas verticales claras, el mismo recurso que usa la entrada de agua.
    const streak = noise(x, Math.floor((y + noise(x, 0, 2) * 6) / 5), 3) > 0.92;
    return streak ? mix(RIVER[band], RIVER[3], band === 3 ? 0 : 0.45) : RIVER[band];
  };

  for (let x = 120; x < ART_WIDTH; x++) {
    const shore = shoreRow(x);
    for (let y = MOUTH_TOP; y < ART_HEIGHT; y++) {
      const dx = x + 0.5 - AXIS;
      // Un poco de irregularidad por tramos para que la orilla no sea una regla.
      const jitter = (noise(Math.sign(dx), Math.floor(y / 2), 4) - 0.5) * 1.2;
      const distance = bankDistance(x, y) + (y < ART_HEIGHT - 3 ? jitter : 0);
      const original = cellAt(x, y);

      if (distance < 0) {
        if (y < 144 && !isWater(original)) continue; // la boca aún no ha empezado
        // El azul del río entra antes por el centro y se funde con el estanque.
        const start = 139 + Math.abs(dx) * 0.6;
        const blend = smoothstep(start, 167, y + (noise(x, y, 5) - 0.5) * 2.5);
        const steps = Math.round(blend * 8) / 8;
        if (steps === 0 && isOpenWater(x, y)) continue;
        const pond = isWater(original) ? original.slice(0, 3) : extendPond(x, y);
        const edgeInBeach = y < shore && distance > -1.2 && !isWater(original);
        const water = mix(pond, riverColor(x, y, dx, halfWidthAt(y, dx)), steps);
        paint(x, y, edgeInBeach ? mix(water, SHALLOW, 0.45) : water);
        continue;
      }

      if (y < shore) {
        // Playa interior: transición tramada de agua somera a arena.
        if (!isWater(original) && !isFoam(original) && distance < 2.2 && noise(x, y, 6) > distance / 2.4) {
          paint(x, y, mix(SHALLOW, original.slice(0, 3), 0.25));
        }
        continue;
      }

      // Orilla exterior: espuma, arena mojada y arena seca con borde roto.
      const lower = smoothstep(160, 169, y);
      if (distance < 1.1) paint(x, y, mix(POND_FOAM, FOAM, lower));
      else if (y === shore || isStone(original)) continue;
      else if (distance < 3.2) paint(x, y, mix(POND_WET_SAND, WET_SAND, lower));
      else if (original[3] < 200 && distance < 6.4 + noise(Math.floor(y / 2), Math.sign(dx), 7) * 2.2) {
        paint(x, y, noise(Math.floor(x / 2), y, 8) > 0.68 ? SAND_DARK : SAND);
      }
    }
  }

  await stampRocks(paint);
  fadeBottom(output, info.width);

  await sharp(output, { raw: { width: info.width, height: info.height, channels: 4 } })
    // Con pérdida, como pond.webp: sin pérdida pesaría más del triple sin verse mejor.
    .webp({ quality: 92, alphaQuality: 100, smartSubsample: true, effort: 6 })
    .toFile(path.join(IMAGES_DIR, "pond-outlet.webp"));
}

/** Unas pocas piedras sobre la arena, siempre fuera del paso del agua. */
async function stampRocks(paint) {
  const frameSize = 24;
  const { data, info } = await sharp(path.join(IMAGES_DIR, "scene/river-rocks.webp"))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const placements = [
    { frame: 5, cx: 138, cy: 168 },
    { frame: 5, cx: 184, cy: 167 },
  ];
  for (const { frame, cx, cy } of placements) {
    for (let y = 0; y < frameSize; y++) {
      for (let x = 0; x < frameSize; x++) {
        const offset = (y * info.width + frame * frameSize + x) * 4;
        if (data[offset + 3] === 0) continue;
        paint(cx - frameSize / 2 + x, cy - frameSize / 2 + y, [...data.subarray(offset, offset + 3)]);
      }
    }
  }
}

/** Desvanece por filas de arte el final de la salida; a los lados se atenúa. */
function fadeBottom(pixels, width) {
  for (let y = (ART_HEIGHT - FADE_ROWS) * POND_SCALE; y < ART_HEIGHT * POND_SCALE; y++) {
    const row = Math.floor(y / POND_SCALE) - (ART_HEIGHT - FADE_ROWS);
    const opacity = 1 - (row + 1) / FADE_ROWS;
    for (let x = 0; x < width; x++) {
      const side = Math.abs(Math.floor(x / POND_SCALE) + 0.5 - AXIS);
      const strength = 1 - smoothstep(30, 38, side);
      const offset = (y * width + x) * 4 + 3;
      pixels[offset] = Math.round(pixels[offset] * (1 - strength * (1 - opacity)));
    }
  }
}

// --------------------------------------------------------------- Máscara ---

async function buildMask() {
  const { data, info } = await sharp(path.join(IMAGES_DIR, "pond-mask.png"))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const output = Buffer.from(data);

  for (let y = MOUTH_TOP * MASK_SCALE; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const offset = (y * info.width + x) * 3;
      const artX = (x + 0.5) / MASK_SCALE - 0.5;
      const artY = (y + 0.5) / MASK_SCALE - 0.5;
      // 0 en la orilla (deja quietas espuma y arena) y pleno a 4 px de arte.
      const inside = smoothstep(0.6, 4, -bankDistance(artX, artY));
      const water = Math.max(data[offset], Math.round(255 * inside));
      // G usa la proporción del original: 56/255 en la cuenca y 1 en la corriente.
      const current = 56 / 255 + (1 - 56 / 255) * smoothstep(142, 166, artY) * inside;
      output[offset] = water;
      output[offset + 1] = Math.max(data[offset + 1], Math.round(water * current));
      // B (cuenca navegable) se queda como estaba: el pato no baja por el río.
    }
  }

  await sharp(output, { raw: { width: info.width, height: info.height, channels: 3 } })
    .png({ compressionLevel: 9 })
    .toFile(path.join(IMAGES_DIR, "pond-mask-outlet.png"));
}

await buildPond();
await buildMask();
console.log("pond-outlet.webp y pond-mask-outlet.png generados");
