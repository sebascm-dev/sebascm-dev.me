/**
 * Genera el escenario del Hero (fase 1), en vista cenital:
 *
 *   tree-nest.webp     130×130     árbol con nido de cigüeña vacío
 *   stork-sit.webp     4 × 64×64   cigüeña posada: reposo, gira la cabeza, se acicala (2)
 *   beach.webp         90×70       playita; el agua queda en el borde inferior
 *   trail.webp         3 × 24×18   manchas para encadenar un sendero
 *   puddle.webp        4 × 52×40   charco con una onda en bucle
 *   reeds-bank.webp    4 × 32×32   matas de juncos
 *   flowers-bank.webp  4 × 24×24   matas de flores
 *   log.webp           64×24       tronco flotante en horizontal (lo gira el código)
 *
 * Uso: node scripts/assets/make-scene-stage.mjs
 *
 * Todo va a public/images/scene/, sin pérdida y con alfa 0 o 255. La luz viene
 * de arriba a la izquierda, como en el prado y las piedras. Los colores del agua
 * y de la arena son los de river-shader.ts.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  addOutline,
  createCanvas,
  createRandom,
  drawLine,
  noise,
  parseHex,
  projectOnSegment,
  saveCanvas,
  smoothNoise,
} from "./pixel-canvas.mjs";

const SCENE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../public/images/scene",
);

const TAU = Math.PI * 2;
/** Dirección de la luz: arriba a la izquierda. */
const LIGHT_ANGLE = -Math.PI * 0.72;

// --------------------------------------------------------------- Paletas ---

const palette = (...colors) => colors.map(parseHex);

const GRASS = palette("#1c2f31", "#27443f", "#335a47", "#406e48", "#4c7d49", "#5c8d4a");
const BLADE_LIGHT = parseHex("#7ba552");
const BLADE_TIP = parseHex("#a0b95c");
const LEAF = palette("#22383d", "#2a4a4a", "#33604c", "#437748", "#5c8f49", "#7ba552", "#97b45a");
const LEAF_OUTLINE = parseHex("#2a2c33");
const EARTH = palette("#4f4237", "#6b5742", "#80694c", "#927a57");
const ROCK = palette("#3b3130", "#5a504d", "#756b66", "#8c837a", "#9d958b");
const STICK = palette("#3a2a22", "#5c4433", "#7f6248", "#a38360", "#c6a97f");
const LINING = palette("#4c3b29", "#6b5437", "#8c7048");
const MUD = palette("#3a2a1d", "#54402a", "#6e5234", "#8a6945");
const WATER = palette("#236071", "#256c75", "#2a7d7c", "#348785", "#52a499");
const FOAM = palette("#b0ded1", "#ccf7f0");
const SAND = palette("#80a08a", "#807d5c", "#a18257", "#a88a5e", "#c7a873", "#d6ba86");
const REED = palette("#24403a", "#3a5f45", "#55784a", "#78944f", "#a3b564");
const CATTAIL = palette("#5e3725", "#8a5434", "#ab7044", "#d8b98a");
const STORK = {
  outline: parseHex("#2b303b"),
  bright: parseHex("#ffffff"),
  white: parseHex("#f1f5fa"),
  shade: parseHex("#d5dee8"),
  deep: parseHex("#8d9aa8"),
  feather: parseHex("#262b37"),
  featherLight: parseHex("#485062"),
  orange: parseHex("#f97316"),
  orangeDark: parseHex("#ea580c"),
  eye: parseHex("#11161f"),
};

// ------------------------------------------------------------ Utilidades ---

const clampIndex = (index, colors) => Math.max(0, Math.min(colors.length - 1, Math.round(index)));
const tone = (colors, index) => colors[clampIndex(index, colors)];
/** 1 si el ángulo mira a la luz, -1 si le da la espalda. */
const lightAt = (angle) => Math.cos(angle - LIGHT_ANGLE);

function forEachCell(canvas, visit) {
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) visit(x, y);
  }
}

/** Vuelca un lienzo sobre otro, respetando la transparencia. */
function paste(target, source, left = 0, top = 0) {
  forEachCell(source, (x, y) => {
    const color = source.get(x, y);
    if (color) target.set(left + x, top + y, color);
  });
}

const save = (canvas, name) => saveCanvas(canvas, path.join(SCENE_DIR, name));

function saveStrip(frames, name) {
  const { width, height } = frames[0];
  const strip = createCanvas(width * frames.length, height);
  frames.forEach((frame, index) => paste(strip, frame, index * width));
  return save(strip, name);
}

/** Hoja larga que se curva: `colorAt(t)` da el color de la raíz (0) a la punta (1). */
function drawBlade(canvas, cx, cy, angle, length, bend, baseWidth, colorAt) {
  const steps = Math.ceil(length * 2);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const heading = angle + bend * t;
    const x = cx + Math.cos(heading) * length * t;
    const y = cy + Math.sin(heading) * length * t;
    canvas.set(Math.round(x), Math.round(y), colorAt(t));
    // La mitad de la raíz es más ancha; la punta se queda en 1 px.
    if (baseWidth > 1 && t < 0.62) {
      const side = Math.abs(Math.cos(heading)) > 0.7 ? [0, 1] : [1, 0];
      canvas.set(Math.round(x) + side[0], Math.round(y) + side[1], colorAt(Math.max(0, t - 0.3)));
    }
  }
}

/** Mata de hierba en estrella, igual que las del prado. */
function drawTuft(canvas, cx, cy, radius, random) {
  const count = Math.round(radius * 2.2);
  const offset = random() * Math.PI;
  for (const layer of [0, 1]) {
    for (let i = 0; i < count; i++) {
      const angle = offset + ((i + layer * 0.5) / count) * TAU + (random() - 0.5) * 0.3;
      const length = radius * (layer ? 0.72 : 1) * (0.75 + random() * 0.35);
      const isLit = lightAt(angle) > -0.2;
      drawLine(canvas, [cx, cy], [cx + Math.cos(angle) * length, cy + Math.sin(angle) * length], (t) => {
        if (!layer) return t > 0.75 && isLit ? GRASS[5] : GRASS[3];
        return t < 0.3 ? GRASS[2] : t > 0.75 && isLit ? BLADE_TIP : isLit ? BLADE_LIGHT : GRASS[5];
      });
    }
  }
}

/** Piedra de canto rodado; `flat` la aplana: casi toda la cara clara, como una losa. */
function drawStone(canvas, cx, cy, rx, ry, { flat = false, seed = 0 } = {}) {
  forEachCell(canvas, (x, y) => {
    const nx = (x - cx) / rx;
    const ny = (y - cy) / ry;
    const lobes = 0.07 * Math.cos(3 * Math.atan2(ny, nx) + seed);
    const distance = Math.hypot(nx, ny) - lobes;
    if (distance > 1 + 0.95 / Math.min(rx, ry)) return;
    if (distance > 1) return canvas.set(x, y, ROCK[0]);
    const light = -nx * 0.5 - ny * 0.8;
    if (!flat) return canvas.set(x, y, ROCK[light > 0.22 ? 3 : light > -0.35 ? 2 : 1]);
    const speck = noise(x, y, seed);
    const base = distance > 0.78 ? (light > 0.1 ? 4 : 1) : 3;
    canvas.set(x, y, ROCK[base === 3 && speck > 0.86 ? 2 : base]);
  });
}

// ------------------------------------------------------- Árbol con nido ---

const NEST = { x: 78, y: 78, radius: 23, cup: 13.5 };

/** Hoja en punta orientada hacia fuera, con la mitad iluminada más clara. */
function drawLeaf(canvas, cx, cy, angle, length, width, level) {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const reach = Math.ceil(length);
  for (let y = Math.floor(cy - reach); y <= cy + reach; y++) {
    for (let x = Math.floor(cx - reach); x <= cx + reach; x++) {
      const along = ((x - cx) * ux + (y - cy) * uy) / (length / 2);
      const across = -(x - cx) * uy + (y - cy) * ux;
      if (Math.abs(along) > 1) continue;
      const half = (width / 2) * (1 - Math.abs(along + 0.15) ** 1.8);
      if (Math.abs(across) > half) continue;
      const isRoot = along < -0.55;
      canvas.set(x, y, tone(LEAF, level - (isRoot ? 1.4 : 0) - (across > half - 0.9 ? 0.6 : 0)));
    }
  }
}

function drawCanopy(canvas, random) {
  // Copas parciales [x, y, radio]: primero las de fuera; las centrales tapan.
  const domes = [
    [35, 28, 22], [63, 22, 18], [90, 31, 21], [105, 57, 18], [103, 84, 19], [84, 103, 19],
    [56, 105, 18], [31, 88, 21], [21, 59, 17], [47, 49, 26], [80, 50, 25], [45, 77, 24], [75, 78, 27],
  ];
  for (const [cx, cy, radius] of domes) {
    // Hueco de sombra bajo cada copa, para separarla de las vecinas.
    forEachCell(canvas, (x, y) => {
      const wobble = (smoothNoise(x, y, 6, cx) - 0.5) * 5;
      if (Math.hypot(x - cx, y - cy) < radius - 1 + wobble) canvas.set(x, y, LEAF[0]);
    });
    // De fuera adentro: cada anillo de hojas pisa la raíz del anterior.
    for (let ring = radius; ring > 0; ring -= 4.4) {
      const count = Math.max(3, Math.round((TAU * ring) / 5.2));
      const turn = random() * TAU;
      for (let i = 0; i < count; i++) {
        const angle = turn + (i / count) * TAU + (random() - 0.5) * 0.35;
        const x = cx + Math.cos(angle) * ring;
        const y = cy + Math.sin(angle) * ring;
        // Volumen de cada copa más el del árbol entero.
        const local = lightAt(angle) * (ring / radius) * 1.5;
        const global = ((62 - x) * 0.5 + (62 - y) * 0.75) / 62;
        const height = (1 - ring / radius) * 1.5;
        const level = 2.7 + local + global + height + (random() - 0.5) * 1.3;
        drawLeaf(canvas, x, y, angle + (random() - 0.5) * 0.5, 7 + random() * 2.5, 4.4, level);
      }
    }
  }
}

/** Nido de palos entrecruzados, más tosco que el de los patos. */
function drawStickNest(canvas, random) {
  const { x: cx, y: cy, radius, cup } = NEST;
  const piece = createCanvas(canvas.width, canvas.height);
  // Sombra que el nido echa sobre la copa.
  forEachCell(canvas, (x, y) => {
    if (canvas.get(x, y) && Math.hypot(x - cx - 2, y - cy - 3) < radius + 1.5) canvas.set(x, y, LEAF[0]);
  });
  forEachCell(piece, (x, y) => {
    const distance = Math.hypot(x - cx, y - cy);
    if (distance < radius - 2) piece.set(x, y, distance < cup ? LINING[0] : STICK[1]);
  });
  // Forro del cuenco: hierba seca en espiral, con el lado de la luz en sombra.
  for (let i = 0; i < 90; i++) {
    const angle = random() * TAU;
    const distance = random() * (cup - 1);
    const sweep = 4 / Math.max(3, distance);
    const isShaded = distance > 8 && lightAt(angle) > 0.1;
    const color = LINING[isShaded ? 0 : random() > 0.45 ? 2 : 1];
    drawLine(
      piece,
      [cx + Math.cos(angle) * distance, cy + Math.sin(angle) * distance],
      [cx + Math.cos(angle + sweep) * distance, cy + Math.sin(angle + sweep) * distance],
      () => color,
    );
  }
  // Palos rectos casi tangentes: cada uno con su sombra debajo.
  for (let i = 0; i < 105; i++) {
    const angle = random() * TAU;
    const distance = cup + 1.5 + random() * (radius - cup - 3);
    const direction = angle + Math.PI / 2 + (random() - 0.5) * 1.1;
    const half = 4 + random() * 5;
    const mx = cx + Math.cos(angle) * distance;
    const my = cy + Math.sin(angle) * distance;
    const from = [mx - Math.cos(direction) * half, my - Math.sin(direction) * half];
    const to = [mx + Math.cos(direction) * half, my + Math.sin(direction) * half];
    const level = 2.5 + lightAt(angle) * 0.7 + (random() - 0.5) * 2;
    const isInCup = ([x, y]) => Math.hypot(x - cx, y - cy) < cup - 1.5;
    if (isInCup(from) || isInCup(to)) continue;
    drawLine(piece, [from[0], from[1] + 1], [to[0], to[1] + 1], () => STICK[0]);
    drawLine(piece, from, to, (t) => tone(STICK, level - (t < 0.12 ? 1 : 0)));
  }
  addOutline(piece, STICK[0]);
  paste(canvas, piece);
}

async function buildTree() {
  const canvas = createCanvas(130, 130);
  const random = createRandom(41);
  drawCanopy(canvas, random);
  addOutline(canvas, LEAF_OUTLINE);
  drawStickNest(canvas, random);
  // Alguna hoja asoma por encima del borde del nido y lo asienta en la copa.
  for (const degrees of [150, 168, 262, 281, 20, 74]) {
    const angle = (degrees * Math.PI) / 180;
    const x = NEST.x + Math.cos(angle) * (NEST.radius + 1);
    const y = NEST.y + Math.sin(angle) * (NEST.radius + 1);
    drawLeaf(canvas, x, y, angle + Math.PI + 0.5, 8, 4.6, 4.3);
  }
  await save(canvas, "tree-nest.webp");
}

// ------------------------------------------------------- Cigüeña posada ---

/**
 * Cabeza y pico sueltos: `angle` es hacia dónde apunta el pico (-90° = arriba).
 * `neck` es el recorrido del cuello, del cuerpo a la cabeza.
 */
const STORK_POSES = [
  { neck: [[32, 24], [32, 14]], head: [32, 12.5], angle: -90 },
  { neck: [[32, 24], [32.5, 15]], head: [33.5, 13.5], angle: -42 },
  { neck: [[32, 23], [30.5, 16.5], [26, 17.5]], head: [25, 20.5], angle: 90 },
  { neck: [[32, 23], [30.5, 16.5], [26, 18.5]], head: [25, 22], angle: 108 },
];

function drawSittingStork({ neck, head, angle }) {
  const canvas = createCanvas(64, 64);
  const layer = (draw) => {
    const piece = createCanvas(64, 64);
    draw(piece);
    addOutline(piece, STORK.outline);
    paste(canvas, piece);
  };

  // Cuerpo y alas plegadas: blancas delante; las plumas negras se cruzan atrás.
  layer((piece) => {
    forEachCell(piece, (column, y) => {
      const x = column + 0.5 - 32;
      const side = Math.abs(x);
      const row = y + 0.5;
      // Silueta: hombros redondos que se afilan hasta la punta de las alas.
      const half =
        row < 28 ? 9.6 * Math.sqrt(Math.max(0, 1 - ((28 - row) / 8.5) ** 2)) : 9.6 - ((row - 28) / 22) ** 1.7 * 6.6;
      if (row > 50 || side > half) return;
      // Cola blanca, que asoma en cuña entre las puntas negras.
      if (row > 45 && side < (row - 43) * 0.45) {
        return piece.set(column, y, side < 1 ? STORK.white : STORK.shade);
      }
      const featherLine = 36 - side * 0.35;
      if (row > featherLine) {
        // Abanico de primarias: filos claros paralelos al borde del ala.
        const vein = Math.floor(half - side) % 3 === 1;
        piece.set(column, y, side < 0.9 && row < 44 ? STORK.shade : vein ? STORK.featherLight : STORK.feather);
        return;
      }
      if (row > featherLine - 1) return piece.set(column, y, STORK.deep);
      // Pliegue del ala junto al lomo y festón de las coberteras.
      if (row > 25 && side > 3 && side < 4) return piece.set(column, y, STORK.shade);
      if (side > 4 && (row + side) % 4 < 1 && row > 27) return piece.set(column, y, STORK.shade);
      if (side > half - 1) return piece.set(column, y, x > 0 ? STORK.deep : STORK.shade);
      piece.set(column, y, side < 3 || x < 0 ? STORK.bright : STORK.white);
    });
  });

  const radians = (angle * Math.PI) / 180;
  const ux = Math.cos(radians);
  const uy = Math.sin(radians);
  layer((piece) => {
    forEachCell(piece, (column, row) => {
      const x = column + 0.5;
      const y = row + 0.5;
      const dx = x - head[0];
      const dy = y - head[1];
      const along = dx * ux + dy * uy;
      const across = -dx * uy + dy * ux;
      if (Math.hypot(along / 3.7, across / 2.9) < 1) {
        const isEye = along > -0.2 && along < 1.2 && Math.abs(across) > 1.8;
        return piece.set(column, row, isEye ? STORK.eye : STORK.bright);
      }
      // Mismas medidas de pico que en vuelo: 4 px en la base y 2 en la punta.
      if (along > 2 && along < 10 && Math.abs(across) < (along < 5 ? 1.7 : 1)) {
        return piece.set(column, row, along > 8 || Math.abs(across) > 1 ? STORK.orangeDark : STORK.orange);
      }
      for (let i = 1; i < neck.length; i++) {
        const { distance } = projectOnSegment(x, y, neck[i - 1], neck[i]);
        if (distance < 2.1) piece.set(column, row, distance > 1.3 ? STORK.shade : STORK.white);
      }
    });
  });
  // El cuello nace del lomo: se borra el contorno que los separaría.
  for (let y = 22; y < 27; y++) {
    for (let x = 30; x < 34; x++) canvas.set(x, y, STORK.bright);
  }
  return canvas;
}

// ----------------------------------------------------------------- Playa ---

/** Fila de la orilla, con un vaivén suave: por debajo ya es agua. */
const BEACH_WATERLINE = 58;
const beachShore = (x) => BEACH_WATERLINE + (smoothNoise(x, 0, 13, 31) - 0.5) * 5 + Math.sin(x / 9) * 0.8;

async function buildBeach() {
  const canvas = createCanvas(90, 70);
  const random = createRandom(9);
  /** Distancia al borde lateral o superior: abanico ancho abajo y estrecho arriba. */
  const inset = (x, y) => {
    const spread = 23 + 19 * Math.min(1, y / 50) ** 0.8;
    const side = spread - Math.abs(x + 0.5 - 45);
    const top = (y - 5) * 0.9 - Math.max(0, Math.abs(x - 45) - 12) * 0.35;
    return Math.min(side, top) + (smoothNoise(x, y, 9, 32) - 0.5) * 9 + (smoothNoise(x, y, 4, 33) - 0.5) * 3;
  };

  forEachCell(canvas, (x, y) => {
    const depth = inset(x, y);
    const shore = beachShore(x);
    const speck = noise(x, y, 34);
    if (depth < 0 || y > 68 || x < 2 || x > 87) return;
    if (y >= shore) {
      // Lengua de agua somera: se deshace en trama para casar con el río.
      const reach = y - shore;
      const lateral = Math.min(1, depth / 7);
      if (reach < 1.4) return canvas.set(x, y, FOAM[speck > 0.35 ? 1 : 0]);
      if (reach < 2.4 && speck > 0.55) return canvas.set(x, y, FOAM[0]);
      const second = 5.4 + Math.sin(x / 5) * 0.9;
      if (Math.abs(reach - second) < 0.6 && Math.floor(x / 5) % 3 !== 0 && lateral > 0.5) {
        return canvas.set(x, y, FOAM[0]);
      }
      if (reach < 4 * lateral + 2 || (reach < 8 * lateral && (x + y) % 2 === 0)) {
        canvas.set(x, y, reach < 3.4 ? WATER[4] : WATER[3]);
      }
      return;
    }
    // Tierra en el contorno, trama y arena en el centro.
    const inland = Math.min(depth, (y - 6) * 0.42 + 1);
    const grain = (speck - 0.5) * 2.4;
    if (inland + grain < 1.6) return canvas.set(x, y, EARTH[0]);
    if (inland + grain < 4.4) return canvas.set(x, y, EARTH[speck > 0.8 ? 2 : 1]);
    if (inland + grain < 6.4) return canvas.set(x, y, EARTH[speck > 0.5 ? 3 : 2]);
    const wet = shore - y;
    if (wet < 5.5 + (smoothNoise(x, y, 6, 35) - 0.5) * 3) return canvas.set(x, y, SAND[wet < 2.2 ? 1 : speck > 0.85 ? 1 : 2]);
    // Ondas de arena que siguen la orilla.
    const ripple = ((wet + smoothNoise(x, y, 11, 36) * 7) % 7) < 1 && smoothNoise(x, y, 7, 37) > 0.42;
    canvas.set(x, y, ripple ? SAND[3] : speck > 0.94 ? SAND[5] : speck < 0.05 ? SAND[3] : SAND[4]);
  });

  // Matas y piedras en los costados y arriba; el paso central queda libre.
  for (const [x, y, radius] of [
    [9, 41, 5], [14, 31, 6], [21, 21, 5], [27, 12, 5], [35, 8, 4], [43, 7, 3], [58, 8, 5], [66, 14, 5],
    [73, 24, 6], [79, 35, 5], [82, 45, 4], [7, 50, 4],
  ]) {
    drawTuft(canvas, x, y, radius, random);
  }
  drawStone(canvas, 12, 51, 4.2, 3.4, { seed: 1 });
  drawStone(canvas, 18.5, 54, 2.4, 2, { seed: 2 });
  drawStone(canvas, 77, 52, 3.6, 3, { seed: 3 });
  drawStone(canvas, 25, 27, 2.6, 2.1, { seed: 4 });
  // Conchas y chinas sueltas.
  for (const [x, y] of [[36, 44], [58, 38], [49, 30], [64, 47]]) {
    canvas.set(x, y, SAND[5]);
    canvas.set(x + 1, y, FOAM[1]);
    canvas.set(x, y + 1, SAND[2]);
    canvas.set(x + 1, y + 1, SAND[2]);
  }
  await save(canvas, "beach.webp");
}

// --------------------------------------------------------------- Sendero ---

function drawTrail(index) {
  const canvas = createCanvas(24, 18);
  const random = createRandom(60 + index);
  const [rx, ry] = [[10.5, 6.6], [9.8, 6.8], [10.8, 6]][index];
  forEachCell(canvas, (x, y) => {
    const distance = Math.hypot((x - 11.5) / rx, (y - 8.5) / ry) + (smoothNoise(x, y, 5, 70 + index) - 0.5) * 0.55;
    if (distance > 1) return;
    const speck = noise(x, y, 71 + index);
    const base = distance > 0.86 ? 0 : distance > 0.66 ? 1 : 2;
    canvas.set(x, y, EARTH[speck > 0.93 ? 3 : speck < 0.08 ? Math.max(0, base - 1) : base]);
  });
  if (index === 1) {
    drawStone(canvas, 7.5, 7, 4.4, 3.4, { flat: true, seed: 1 });
    drawStone(canvas, 16, 10.5, 4.2, 3.2, { flat: true, seed: 3.4 });
  }
  if (index === 2) {
    drawStone(canvas, 12.5, 8.5, 5, 3.5, { flat: true, seed: 5 });
    drawStone(canvas, 4.5, 11, 1.6, 1.3, { seed: 2 });
  }
  if (index === 0) {
    drawStone(canvas, 6, 6, 1.7, 1.4, { seed: 2 });
    drawStone(canvas, 17, 11, 2, 1.6, { seed: 4 });
  }
  // Briznas que invaden el borde.
  for (const [x, y] of [[3, 12], [20, 5], [12 + index, 14]]) drawTuft(canvas, x, y, 2, random);
  return canvas;
}

// ---------------------------------------------------------------- Charco ---

function drawPuddle(frame) {
  const canvas = createCanvas(52, 40);
  const random = createRandom(15);
  const level = (x, y) => {
    const main = 1 - Math.hypot((x - 24) / 21, (y - 20) / 15);
    const side = 1 - Math.hypot((x - 36) / 13, (y - 23) / 11);
    return Math.max(main, side * 0.8) + (smoothNoise(x, y, 8, 80) - 0.5) * 0.3;
  };
  forEachCell(canvas, (x, y) => {
    const depth = level(x, y);
    const speck = noise(x, y, 81);
    if (depth < 0) return;
    if (depth < 0.24) {
      // Barro: húmedo y oscuro junto al agua, con el labio exterior iluminado.
      const lit = level(x - 2, y - 2) < depth;
      const base = depth > 0.17 ? 0 : depth > 0.07 ? (lit ? 2 : 1) : 1;
      canvas.set(x, y, MUD[speck > 0.9 ? Math.min(3, base + 1) : base]);
      return;
    }
    if (depth < 0.29) return canvas.set(x, y, WATER[4]);
    let shade = depth < 0.42 ? 3 : depth < 0.62 ? 2 : 1;
    // Onda: anillos separados 12 px que avanzan 3 px por fotograma, en bucle.
    const radius = Math.hypot(x - 21, (y - 19) * 1.25);
    const phase = (((radius - frame * 3) % 12) + 12) % 12;
    if (radius < 17 && phase < 1.2 && noise(Math.floor(Math.atan2(y - 19, x - 21) * 3), 0, 82) > 0.25) {
      shade = Math.min(4, shade + (radius < 11 ? 2 : 1));
    }
    canvas.set(x, y, WATER[shade]);
  });
  // Reflejo fijo del cielo y una hoja flotando que se mece 1 px.
  for (const [x, y, length] of [[13, 14, 4], [15, 12, 3], [37, 27, 3]]) {
    for (let i = 0; i < length; i++) canvas.set(x + i, y, FOAM[0]);
  }
  const drift = [0, 0, 1, 1][frame];
  canvas.set(35 + drift, 19, LEAF[6]);
  canvas.set(36 + drift, 19, LEAF[5]);
  canvas.set(36 + drift, 20, LEAF[4]);
  canvas.set(37 + drift, 20, LEAF[4]);
  drawStone(canvas, 7, 27, 2.6, 2.1, { seed: 1 });
  drawStone(canvas, 45, 14, 2.2, 1.8, { seed: 3 });
  for (const [x, y, radius] of [[9, 12, 3], [40, 32, 4], [45, 28, 3], [20, 34, 3]]) {
    drawTuft(canvas, x, y, radius, random);
  }
  return canvas;
}

// ------------------------------------------------------- Matas de orilla ---

function drawReeds(index) {
  const canvas = createCanvas(32, 32);
  const random = createRandom(100 + index * 7);
  const center = 15.5;
  const count = [15, 13, 17, 14][index];
  const lean = [0.4, 2.5, 4.4, 5.6][index]; // hacia dónde se vence la mata
  for (const layer of [0, 1, 2]) {
    for (let i = 0; i < count - layer * 3; i++) {
      const angle = (i / (count - layer * 3)) * TAU + layer * 0.21 + (random() - 0.5) * 0.35;
      const reach = [14, 11.5, 8][layer] * (0.8 + random() * 0.2) * (0.9 + 0.1 * Math.cos(angle - lean));
      const isLit = lightAt(angle) > -0.1;
      const base = layer * 0.7 + (isLit ? 1 : 0.2);
      drawBlade(canvas, center, center, angle, reach, (random() - 0.5) * 0.7, 2, (t) =>
        tone(REED, t < 0.25 ? 0 : base + t * 1.5),
      );
    }
  }
  // Espadañas tumbadas hacia fuera: puro marrón con la punta clara.
  const cattails = [[0.7, 3.6], [2.2], [5.3, 1.5, 3.4], [4.1, 0.3]][index];
  for (const angle of cattails) {
    const at = (distance, across = 0) => [
      center + Math.cos(angle) * distance - Math.sin(angle) * across,
      center + Math.sin(angle) * distance + Math.cos(angle) * across,
    ];
    drawLine(canvas, at(2), at(7), () => REED[3]);
    drawLine(canvas, at(7, 1), at(11, 1), () => CATTAIL[0]);
    drawLine(canvas, at(7), at(11.5), () => CATTAIL[1]);
    drawLine(canvas, at(7.5, -1), at(10.5, -1), () => CATTAIL[2]);
    drawLine(canvas, at(12), at(13), () => CATTAIL[3]);
  }
  addOutline(canvas, GRASS[0]);
  return canvas;
}

const PETALS = {
  white: palette("#eef5f2", "#b9cdd0", "#e8b93f"),
  yellow: palette("#f5d257", "#c98f2e", "#9c5b24"),
  cyan: palette("#22d3ee", "#1593ad", "#e6fbff"),
};

/** Flor de cinco celdas en cruz (o de 5×5 si es grande), con sombra debajo. */
function drawFlower(canvas, x, y, [petal, shade, heart], isBig) {
  const cells = isBig
    ? [[0, -2], [-1, -1], [1, -1], [-2, 0], [-1, 0], [1, 0], [2, 0], [0, -1], [0, 1], [-1, 1], [1, 1], [0, 2]]
    : [[0, -1], [-1, 0], [1, 0], [0, 1]];
  for (const [dx, dy] of cells) canvas.set(x + dx, y + dy + 1, GRASS[1]);
  for (const [dx, dy] of cells) canvas.set(x + dx, y + dy, dx + dy > 1 || (isBig && dy === 2) ? shade : petal);
  canvas.set(x, y, heart);
}

function drawFlowers(index) {
  const canvas = createCanvas(24, 24);
  const random = createRandom(200 + index * 3);
  // Cojín de hojas: varias matas pequeñas solapadas.
  const cushions = [
    [[8, 9, 6], [15, 10, 6], [11, 15, 6]],
    [[9, 14, 6], [14, 8, 6], [16, 15, 5]],
    [[7, 12, 5], [13, 8, 6], [16, 14, 6], [10, 16, 5]],
    [[10, 8, 6], [8, 15, 5], [15, 13, 6]],
  ][index];
  for (const [x, y, radius] of cushions) drawTuft(canvas, x, y, radius, random);
  addOutline(canvas, GRASS[0]);
  const flowers = [
    [["white", 7, 7, 1], ["white", 15, 9, 1], ["white", 10, 15, 1], ["white", 17, 15, 0], ["white", 11, 5, 0]],
    [["yellow", 8, 13, 1], ["yellow", 15, 8, 1], ["yellow", 15, 16, 1], ["yellow", 9, 7, 0], ["yellow", 19, 12, 0]],
    [["white", 13, 7, 1], ["yellow", 7, 12, 1], ["white", 16, 14, 1], ["yellow", 11, 17, 0], ["yellow", 18, 8, 0]],
    [["cyan", 10, 8, 1], ["white", 16, 12, 1], ["white", 8, 15, 1], ["cyan", 14, 17, 0], ["cyan", 16, 6, 0]],
  ][index];
  for (const [kind, x, y, isBig] of flowers) drawFlower(canvas, x, y, PETALS[kind], isBig === 1);
  return canvas;
}

// ------------------------------------------------------- Tronco flotante ---

/**
 * El tronco gira con el cauce, así que aquí la luz no viene de ningún lado: el
 * lomo es claro y los dos costados se oscurecen por igual.
 */
async function buildLog() {
  const width = 64;
  const height = 24;
  const canvas = createCanvas(width, height);
  // Eje apenas curvado y grosor desigual, para que no parezca un tablón.
  const axisAt = (x) => (height - 1) / 2 + Math.sin(x / 11 + 0.6) * 0.8;
  const halfAt = (x, side) => {
    const taper = 8.6 - (x / width) * 1.2;
    const bumps = (smoothNoise(x, side, 6, 90) - 0.5) * 1.7;
    const end = Math.min(x - 2, 61 - x);
    return taper + bumps - 2.6 * Math.max(0, 1 - end / 6) ** 2;
  };

  // Muñones cortos junto a los extremos, fuera del sitio de los patitos.
  for (const [from, to] of [[[11, 7], [7.5, 2.5]], [[52, 16], [55.5, 20.5]]]) {
    forEachCell(canvas, (x, y) => {
      const { t, distance } = projectOnSegment(x, y, from, to);
      if (distance < 1.9) canvas.set(x, y, STICK[t > 0.95 ? 3 : distance > 1.2 ? 1 : 2]);
    });
  }

  forEachCell(canvas, (x, y) => {
    const across = y - axisAt(x);
    const half = halfAt(x, across < 0 ? 0 : 50);
    const ratio = Math.abs(across) / half;
    // Extremos rotos: cada fila se astilla a una altura distinta.
    const left = 2 + noise(0, y, 91) * 2.6 + ratio ** 3 * 2.5;
    const right = 61 - noise(1, y, 92) * 3.2 - ratio ** 3 * 2.5;
    if (ratio > 1 || x < left || x > right) return;

    const end = Math.min(x - left, right - x);
    if (end < 1.8 && ratio < 0.8) return canvas.set(x, y, STICK[end < 0.9 ? 4 : 3]); // madera viva
    if (end < 3) return canvas.set(x, y, STICK[1]);

    // Tres franjas simétricas dan el volumen redondo; el tramado las une.
    const dither = (noise(x, y, 98) - 0.5) * 0.14;
    const level = ratio + dither < 0.46 ? 3 : ratio + dither < 0.78 ? 2 : 1;
    // Corteza: surcos largos que serpentean y se interrumpen.
    const wave = across + (smoothNoise(x, 0, 8, 94) - 0.5) * 3 + 30;
    const row = Math.floor(wave / 2.7);
    const run = noise(Math.floor((x + noise(row, 0, 95) * 13) / 7), row, 96);
    if (wave - row * 2.7 < 1 && run > 0.4) return canvas.set(x, y, STICK[level - 1]);
    canvas.set(x, y, STICK[level === 3 && run > 0.78 && wave - row * 2.7 < 2 ? 4 : level]);
  });

  // Un nudo a cada extremo del lomo.
  for (const [cx, cy] of [[10, 13.5], [54, 10]]) {
    forEachCell(canvas, (x, y) => {
      const distance = Math.hypot((x - cx) / 1.4, y - cy);
      if (distance < 2.1) canvas.set(x, y, STICK[distance < 0.8 ? 0 : distance < 1.5 ? 2 : 1]);
    });
  }
  // Musgo pegado a los costados, solo hacia las puntas.
  for (const [cx, cy, rx] of [[13, 19, 5], [20, 20, 3.5], [45, 3.5, 4.5], [52, 5, 4]]) {
    forEachCell(canvas, (x, y) => {
      if (!canvas.get(x, y)) return;
      const distance = Math.hypot((x - cx) / rx, (y - cy) / 2.1) + (noise(x, y, 97) - 0.5) * 0.7;
      if (distance < 1) canvas.set(x, y, distance < 0.4 ? BLADE_LIGHT : distance < 0.75 ? GRASS[5] : GRASS[3]);
    });
  }

  // Brotes con hojitas que nacen de los muñones.
  for (const [x, y, direction] of [[9, 4, 1], [54, 19, -1]]) {
    for (const [dx, dy, color] of [
      [0, 0, GRASS[4]], [1, -1, BLADE_LIGHT], [2, -1, BLADE_TIP], [3, -2, BLADE_TIP], [2, -2, BLADE_LIGHT],
      [1, 0, GRASS[5]], [2, 0, GRASS[5]], [3, 0, BLADE_LIGHT],
    ]) {
      canvas.set(x + dx * direction, y + dy * direction, color);
    }
  }
  addOutline(canvas, STICK[0]);
  await save(canvas, "log.webp");
}

// ------------------------------------------------------------- Ejecución ---

await buildTree();
await saveStrip(STORK_POSES.map(drawSittingStork), "stork-sit.webp");
await buildBeach();
await saveStrip([0, 1, 2].map(drawTrail), "trail.webp");
await saveStrip([0, 1, 2, 3].map(drawPuddle), "puddle.webp");
await saveStrip([0, 1, 2, 3].map(drawReeds), "reeds-bank.webp");
await saveStrip([0, 1, 2, 3].map(drawFlowers), "flowers-bank.webp");
await buildLog();
console.log("Escenario generado en public/images/scene/");
