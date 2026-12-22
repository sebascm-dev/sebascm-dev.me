/**
 * Genera la casa de los patos de la portada, en vista cenital:
 *
 *   public/images/scene/meadow.webp  220×170  prado (solo el suelo)
 *   public/images/scene/nest.webp     48×48   nido con dos huevos
 *   public/images/scene/food.webp     56×48   trigo, grano y lechuga
 *
 * Uso: node scripts/assets/make-duck-home.mjs
 * (necesita river-rocks.webp, que genera make-scene-sprites.mjs)
 *
 * Encima del prado van el nido, centrado en (80, 70), y la comida, en (152, 108):
 * por eso esas zonas quedan despejadas. La luz viene de arriba a la izquierda,
 * como en las piedras del estanque.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  addOutline,
  createCanvas,
  createRandom,
  drawLine,
  noise,
  parseHex,
  saveCanvas,
  smoothNoise,
} from "./pixel-canvas.mjs";

const SCENE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../public/images/scene",
);

const NEST_SPOT = { x: 80, y: 70 };
const FOOD_SPOT = { x: 152, y: 108 };

// ----------------------------------------------------------------- Prado ---

// Verdes de tree.webp y bush.webp, del más oscuro (borde) al más claro.
const GRASS = ["#1c2f31", "#27443f", "#335a47", "#406e48", "#4c7d49", "#5c8d4a"].map(parseHex);
const BLADE_LIGHT = parseHex("#7ba552");
const BLADE_TIP = parseHex("#a0b95c");
const EARTH = ["#4f4237", "#6b5742", "#80694c", "#927a57"].map(parseHex);
const ROCK = {
  outline: parseHex("#3b3130"),
  dark: parseHex("#5a504d"),
  base: parseHex("#756b66"),
  light: parseHex("#8c837a"),
};
const FLOWERS = {
  white: { petal: parseHex("#e9f0ea"), heart: parseHex("#e5b84a") },
  yellow: { petal: parseHex("#e8c454"), heart: parseHex("#b9782e") },
  pink: { petal: parseHex("#d98aa4"), heart: parseHex("#f1d9a0") },
};

/** Lóbulos que forman la isla: [cx, cy, rx, ry]. */
const LOBES = [
  [76, 70, 62, 55],
  [150, 104, 57, 50],
  [112, 100, 60, 48],
  [48, 98, 34, 32],
  [172, 78, 30, 30],
  [158, 126, 44, 32],
];

/** Profundidad aproximada en px desde la orilla: positiva dentro del prado. */
function meadowDepth(x, y) {
  let depth = -Infinity;
  for (const [cx, cy, rx, ry] of LOBES) {
    depth = Math.max(depth, (1 - Math.hypot((x - cx) / rx, (y - cy) / ry)) * Math.min(rx, ry));
  }
  const coarse = (smoothNoise(x, y, 19, 1) - 0.5) * 11;
  const fine = (smoothNoise(x, y, 5, 2) - 0.5) * 5;
  return depth + coarse + fine - 1;
}

/** Tierra pisada: rodea el nido, baja hasta la comida y asoma en dos claros. */
function earthAmount(x, y) {
  const spot = (cx, cy, rx, ry) => 1 - Math.hypot((x - cx) / rx, (y - cy) / ry);
  // Senda en curva entre el nido y la comida.
  const t = Math.max(0, Math.min(1, (x - NEST_SPOT.x) / (FOOD_SPOT.x - NEST_SPOT.x)));
  const pathY = NEST_SPOT.y + (FOOD_SPOT.y - NEST_SPOT.y) * t * t * (3 - 2 * t) + 4;
  const trail = x > NEST_SPOT.x && x < FOOD_SPOT.x ? 1 - Math.abs(y - pathY) / 8 : -1;
  const shape = Math.max(
    spot(NEST_SPOT.x, NEST_SPOT.y + 2, 31, 28),
    spot(FOOD_SPOT.x - 2, FOOD_SPOT.y + 1, 25, 17),
    trail * 0.4,
    spot(44, 116, 12, 8),
    spot(178, 70, 11, 8),
  );
  return shape + (smoothNoise(x, y, 11, 3) - 0.5) * 0.5 + (smoothNoise(x, y, 4, 9) - 0.5) * 0.3 + (noise(x, y, 4) - 0.5) * 0.12;
}

const isNear = (x, y, spot, rx, ry) => Math.hypot((x - spot.x) / rx, (y - spot.y) / ry) < 1;
/** Zonas que tapan el nido y la comida: ahí no se plantan adornos. */
const isReserved = (x, y) => isNear(x, y, NEST_SPOT, 31, 30) || isNear(x, y, FOOD_SPOT, 33, 26);

function paintGround(canvas) {
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const depth = meadowDepth(x, y);
      if (depth <= 0) continue;
      const earth = earthAmount(x, y);
      if (earth > 0 && depth > 7) {
        // Borde de tierra oscuro, como si la hierba le diera sombra.
        const tone = earth < 0.07 ? 0 : earth < 0.2 ? 1 : 2;
        const speck = noise(x, y, 5);
        canvas.set(x, y, EARTH[speck > 0.965 ? 3 : speck < 0.05 ? Math.max(0, tone - 1) : tone]);
        continue;
      }
      // El tono sube con la profundidad y varía en manchas; el tramado los une.
      const patches = (smoothNoise(x, y, 23, 6) - 0.5) * 2.6 + (smoothNoise(x, y, 8, 7) - 0.5) * 1.3;
      const rim = Math.min(depth / 4.2, 3.7);
      const dither = ((x + y) % 2 ? 0.16 : -0.16) + (noise(x, y, 8) - 0.5) * 0.3;
      const level = Math.round(rim + (depth > 6 ? patches * Math.min(1, depth / 18) : 0) + dither);
      canvas.set(x, y, GRASS[Math.max(0, Math.min(GRASS.length - 1, level))]);
    }
  }
}

/** Briznas sueltas: trazos de 2 px, más densos cerca de la orilla. */
function scatterBlades(canvas, random) {
  for (let i = 0; i < 1500; i++) {
    const x = Math.floor(random() * canvas.width);
    const y = Math.floor(random() * canvas.height);
    const depth = meadowDepth(x, y);
    if (depth < 4 || earthAmount(x, y) > -0.04) continue;
    if (depth > 22 && random() > 0.45) continue;
    const isLight = random() > 0.4;
    canvas.set(x, y, isLight ? BLADE_LIGHT : GRASS[2]);
    canvas.set(x + (random() > 0.5 ? 1 : 0), y + 1, isLight ? GRASS[5] : GRASS[2]);
  }
}

/** Mata vista desde arriba: hojas que salen en estrella del centro. */
function drawTuft(canvas, cx, cy, radius, random) {
  const blades = Math.round(radius * 2.2);
  const offset = random() * Math.PI;
  for (const layer of [0, 1]) {
    for (let i = 0; i < blades; i++) {
      const angle = offset + ((i + layer * 0.5) / blades) * Math.PI * 2 + (random() - 0.5) * 0.3;
      const length = radius * (layer ? 0.72 : 1) * (0.75 + random() * 0.35);
      const isLit = Math.cos(angle + Math.PI * 0.75) > -0.2;
      const tip = [cx + Math.cos(angle) * length, cy + Math.sin(angle) * length];
      drawLine(canvas, [cx, cy], tip, (t) => {
        if (!layer) return t > 0.75 && isLit ? GRASS[5] : GRASS[3];
        return t < 0.3 ? GRASS[2] : t > 0.75 && isLit ? BLADE_TIP : isLit ? BLADE_LIGHT : GRASS[5];
      });
    }
  }
}

/** Hierba que rebosa la orilla hacia fuera, para que no quede un corte limpio. */
function fringeRim(canvas, random) {
  for (let y = 4; y < canvas.height - 4; y++) {
    for (let x = 4; x < canvas.width - 4; x++) {
      const depth = meadowDepth(x, y);
      if (depth < 0.2 || depth > 2 || random() > 0.2) continue;
      const gx = meadowDepth(x + 2, y) - meadowDepth(x - 2, y);
      const gy = meadowDepth(x, y + 2) - meadowDepth(x, y - 2);
      const size = Math.hypot(gx, gy) || 1;
      const length = 2 + random() * 3;
      const lean = (random() - 0.5) * 2;
      const tip = [x - (gx / size) * length + lean, y - (gy / size) * length + lean];
      const color = GRASS[random() > 0.55 ? 3 : 2];
      drawLine(canvas, [x, y], tip, (t) => (t > 0.7 && random() > 0.6 ? GRASS[4] : color));
    }
  }
}

/** Piedrecita con el sombreado de las del estanque. */
function drawPebble(canvas, cx, cy, rx, ry) {
  for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 2; y++) {
    for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const distance = Math.hypot(nx, ny) + (noise(x, y, cx) - 0.5) * 0.1;
      if (distance > 1 + 0.9 / Math.min(rx, ry)) continue;
      if (distance > 1) canvas.set(x, y, ROCK.outline);
      else {
        const light = -nx * 0.5 - ny * 0.8;
        canvas.set(x, y, light > 0.22 ? ROCK.light : light > -0.35 ? ROCK.base : ROCK.dark);
      }
    }
  }
}

/** Copia un fotograma de river-rocks.webp centrado en (cx, cy). */
function stampRock(canvas, sheet, frame, cx, cy) {
  const size = 24;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = (y * sheet.info.width + frame * size + x) * 4;
      if (sheet.data[offset + 3] === 0) continue;
      canvas.set(cx - size / 2 + x, cy - size / 2 + y, [...sheet.data.subarray(offset, offset + 3)]);
    }
  }
}

function drawFlower(canvas, x, y, { petal, heart }, isSmall) {
  if (isSmall) {
    canvas.set(x, y, petal);
    canvas.set(x, y + 1, GRASS[2]);
    return;
  }
  canvas.set(x + 1, y + 1, GRASS[2]);
  canvas.set(x - 1, y + 1, GRASS[2]);
  for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) canvas.set(x + dx, y + dy, petal);
  canvas.set(x, y, heart);
}

async function buildMeadow() {
  const canvas = createCanvas(220, 170);
  const random = createRandom(20261222);
  const sheet = await sharp(path.join(SCENE_DIR, "river-rocks.webp"))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  paintGround(canvas);
  fringeRim(canvas, random);
  scatterBlades(canvas, random);

  /** Punto de la orilla en una dirección, `inset` px hacia dentro. */
  const rimPoint = (degrees, inset) => {
    const angle = (degrees * Math.PI) / 180;
    for (let radius = 130; radius > 0; radius--) {
      const x = 112 + Math.cos(angle) * radius;
      const y = 88 + Math.sin(angle) * radius;
      if (meadowDepth(x, y) > inset) return [Math.round(x), Math.round(y)];
    }
    return [112, 88];
  };

  // Matas y piedras por grupos irregulares, no repartidas por igual.
  for (const [degrees, radius] of [
    [8, 6], [16, 4], [47, 5], [78, 6], [86, 4], [118, 5], [150, 6], [158, 4],
    [186, 5], [214, 6], [221, 4], [258, 5], [292, 5], [300, 4], [333, 5],
  ]) {
    drawTuft(canvas, ...rimPoint(degrees, 5), radius, random);
  }
  for (const [frame, degrees, inset] of [
    [3, 30, 5], [0, 134, 6], [4, 236, 6], [5, 24, 5], [5, 142, 5], [5, 229, 4], [5, 345, 4], [5, 98, 4],
  ]) {
    stampRock(canvas, sheet, frame, ...rimPoint(degrees, inset));
  }
  for (const [degrees, inset, rx, ry] of [
    [37, 5, 3, 2.5], [102, 6, 2.5, 2], [127, 5, 3, 2.6], [172, 4, 3.4, 2.8], [177, 5, 2, 1.7],
    [243, 5, 2.6, 2.2], [275, 4, 3, 2.5], [279, 5, 2, 1.6], [318, 4, 3.2, 2.7], [349, 6, 2, 1.8],
    [66, 4, 2.8, 2.3],
  ]) {
    drawPebble(canvas, ...rimPoint(degrees, inset), rx, ry);
  }

  // Florecillas en corros, lejos del nido y de la comida.
  for (const [cx, cy, kind, count] of [
    [40, 48, "white", 5], [112, 38, "yellow", 5], [30, 88, "pink", 4], [78, 128, "white", 5],
    [104, 122, "yellow", 4], [190, 92, "pink", 4], [150, 66, "white", 4], [186, 128, "yellow", 4],
    [122, 140, "pink", 3],
  ]) {
    for (let i = 0; i < count; i++) {
      const x = Math.round(cx + (random() - 0.5) * 20);
      const y = Math.round(cy + (random() - 0.5) * 15);
      if (isReserved(x, y) || meadowDepth(x, y) < 6 || earthAmount(x, y) > -0.05) continue;
      if (!GRASS.includes(canvas.get(x, y)) || !GRASS.includes(canvas.get(x, y + 1))) continue; // piedra
      drawFlower(canvas, x, y, FLOWERS[kind], i % 2 === 1);
    }
  }
  // Un par de matas pequeñas dentro, para romper el verde.
  for (const [x, y] of [[116, 58], [60, 112], [96, 136], [184, 106], [36, 68]]) {
    drawTuft(canvas, x, y, 3, random);
  }

  await saveCanvas(canvas, path.join(SCENE_DIR, "meadow.webp"));
}

// ------------------------------------------------------------------ Nido ---

const STRAW = ["#5b4229", "#7d5c33", "#a37c41", "#c49a50", "#dcb866", "#efd68c"].map(parseHex);
const TWIG = ["#4a3528", "#6d4f38"].map(parseHex);
const NEST_OUTLINE = parseHex("#33261f");
const EGG = ["#a89c86", "#d9cfb8", "#f1ead8", "#ffffff"].map(parseHex);

async function buildNest() {
  const canvas = createCanvas(48, 48);
  const random = createRandom(77);
  const center = 23.5;
  const cupRadius = 12.5;
  const rimRadius = (angle) => 19 + Math.sin(angle * 3 + 1) * 0.7 + Math.sin(angle * 5) * 0.6;

  // Base: aro en sombra y cuenco hundido.
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < 48; x++) {
      const radius = Math.hypot(x - center, y - center);
      if (radius > rimRadius(Math.atan2(y - center, x - center))) continue;
      canvas.set(x, y, radius < cupRadius ? STRAW[0] : STRAW[1]);
    }
  }

  // Paja tendida siguiendo la curva: primero el cuenco, luego el aro.
  const layStraw = (radius, sweep, toneAt, skew) => {
    const angle = random() * Math.PI * 2;
    const point = (a, r) => [center + Math.cos(a) * r, center + Math.sin(a) * r];
    const tone = toneAt(angle, radius);
    drawLine(canvas, point(angle, radius), point(angle + sweep / radius, radius + skew), (t) =>
      STRAW[Math.max(0, Math.min(5, tone - (t < 0.15 ? 1 : 0)))],
    );
  };
  // Más clara arriba a la izquierda, donde da la luz.
  const lightAt = (angle) => Math.cos(angle + Math.PI * 0.72);
  for (let i = 0; i < 70; i++) {
    layStraw(
      random() * (cupRadius - 1),
      3 + random() * 4,
      (angle, radius) => (radius > 8 && lightAt(angle) > 0 ? 0 : random() > 0.45 ? 2 : 1),
      0,
    );
  }
  for (let i = 0; i < 190; i++) {
    const radius = cupRadius + 0.6 + random() * 5.6;
    layStraw(
      radius,
      5 + random() * 5,
      (angle, r) => Math.round(2.6 + lightAt(angle) * 0.9 + (random() - 0.5) * 2.4 - (r > 17.5 ? 0.8 : 0)),
      (random() - 0.5) * 3,
    );
  }

  // Ramitas y pajas que se salen del aro.
  for (let i = 0; i < 15; i++) {
    const angle = (i / 15) * Math.PI * 2 + random() * 0.3;
    const from = 15 + random() * 2;
    const to = 20 + random() * 2;
    const turn = 0.22 + random() * 0.25;
    const isTwig = i % 3 !== 0;
    drawLine(
      canvas,
      [center + Math.cos(angle) * from, center + Math.sin(angle) * from],
      [center + Math.cos(angle + turn) * to, center + Math.sin(angle + turn) * to],
      (t) => (isTwig ? TWIG[t > 0.4 ? 1 : 0] : STRAW[4]),
    );
  }

  // Dos huevos arrimados a la izquierda: el resto del cuenco es para la pata.
  for (const [cx, cy, tilt] of [[16.6, 19.6, 0.5], [17.6, 28, -0.45]]) {
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const along = dx * Math.sin(tilt) + dy * Math.cos(tilt);
        const across = dx * Math.cos(tilt) - dy * Math.sin(tilt);
        const distance = Math.hypot(across / (3.3 + along * 0.1), along / 4.3);
        if (distance > 1.27) continue;
        const light = -dx * 0.16 - dy * 0.2;
        const tone = distance < 0.35 && light > 0.05 ? 3 : light > -0.25 ? 2 : light > -0.72 ? 1 : 0;
        canvas.set(x, y, distance > 1 ? NEST_OUTLINE : EGG[tone]);
      }
    }
  }

  addOutline(canvas, NEST_OUTLINE);
  await saveCanvas(canvas, path.join(SCENE_DIR, "nest.webp"));
}

// ---------------------------------------------------------------- Comida ---

const WHEAT = ["#8a5f2c", "#b98a3c", "#dcae4e", "#f3d57c"].map(parseHex);
const STEM = ["#8f8442", "#b5a653"].map(parseHex);
const LETTUCE = ["#4d7a35", "#6da044", "#93c257", "#c5e08a", "#e6f0c0"].map(parseHex);
const FOOD_OUTLINE = parseHex("#3a2c22");

/** Hoja de lechuga: borde rizado, nervio claro y nervios laterales. */
function drawLettuce(canvas, cx, cy, angle, length, width) {
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const along = (dx * Math.cos(angle) + dy * Math.sin(angle)) / length; // -1 tallo, 1 punta
      const across = -dx * Math.sin(angle) + dy * Math.cos(angle);
      if (Math.abs(along) > 1) continue;
      const ruffle = Math.sin(along * 11 + (across > 0 ? 0 : 1.5)) * 0.9;
      const half = width * Math.sqrt(1 - along * along) * (0.72 + along * 0.32) + ruffle;
      if (Math.abs(across) > half) continue;
      const edge = half - Math.abs(across);
      let tone = across * Math.cos(angle) < 0 ? 2 : 1;
      if (edge < 1.1) tone = across * Math.cos(angle) < 0 ? 3 : 0;
      else if (Math.abs((along * length - Math.abs(across) * 0.8) % 4) < 0.8) tone = Math.max(0, tone - 1);
      if (Math.abs(across) < 0.75 && along < 0.65) tone = along < -0.3 ? 4 : 3;
      canvas.set(x, y, LETTUCE[tone]);
    }
  }
}

/** Espiga tumbada: tallo, granos en espiga y barbas en la punta. */
function drawWheatEar(canvas, x, y, angle, stemLength) {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const at = (along, across) => [x + ux * along - uy * across, y + uy * along + ux * across];
  const earLength = 15;
  drawLine(canvas, at(-stemLength, 0), at(0, 0), (t) => STEM[t > 0.5 ? 1 : 0]);
  for (const across of [-3.4, -1.2, 1.2, 3.4]) {
    drawLine(canvas, at(earLength - 2, across * 0.4), at(earLength + 4, across), () => WHEAT[1]);
  }
  for (let i = 0; i < 6; i++) {
    for (const side of [-1, 1]) {
      const spread = i === 5 ? 0.9 : 1.7;
      const from = at(i * 2.6, side * spread * 0.7);
      const to = at(i * 2.6 + 2.2, side * (spread + 0.5));
      // El lado que mira a la luz va más claro.
      const isLit = side * ux < 0;
      drawLine(canvas, from, to, (t) => WHEAT[t > 0.6 ? (isLit ? 3 : 2) : isLit ? 2 : 1]);
    }
    const [mx, my] = at(i * 2.6, 0);
    canvas.set(Math.round(mx), Math.round(my), WHEAT[0]);
  }
}

async function buildFood() {
  const canvas = createCanvas(56, 48);
  const random = createRandom(5);
  // Cada pieza se perfila antes de poner la siguiente, para que no se empasten.
  const layer = (draw) => {
    const piece = createCanvas(56, 48);
    draw(piece);
    addOutline(piece, FOOD_OUTLINE);
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 56; x++) if (piece.get(x, y)) canvas.set(x, y, piece.get(x, y));
    }
  };

  layer((piece) => drawLettuce(piece, 43, 35, 0.35, 10.5, 7.5));
  layer((piece) => drawLettuce(piece, 32, 39, 2.6, 8, 6));
  layer((piece) => drawWheatEar(piece, 21, 9, -0.12, 15));
  layer((piece) => drawWheatEar(piece, 26, 19, 0.1, 17));
  layer((piece) => drawWheatEar(piece, 14, 29, -0.1, 10));

  // Grano suelto: 2 px con su sombra, más junto cerca del centro.
  for (let i = 0; i < 34; i++) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random());
    const x = Math.round(24 + Math.cos(angle) * radius * 22);
    const y = Math.round(27 + Math.sin(angle) * radius * 18);
    if (x < 1 || x > 53 || y < 1 || y > 45) continue;
    if ([0, 1, 2].some((dx) => canvas.get(x + dx, y) || canvas.get(x + dx, y + 1))) continue;
    canvas.set(x, y, WHEAT[3]);
    canvas.set(x + 1, y, WHEAT[2]);
    canvas.set(x, y + 1, WHEAT[0]);
    canvas.set(x + 1, y + 1, FOOD_OUTLINE);
  }
  await saveCanvas(canvas, path.join(SCENE_DIR, "food.webp"));
}

await buildMeadow();
await buildNest();
await buildFood();
console.log("meadow.webp, nest.webp y food.webp generados");
