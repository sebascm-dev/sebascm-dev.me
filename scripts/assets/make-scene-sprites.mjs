/**
 * Genera los sprites pixel-art de la escena cenital de la portada:
 *
 *   public/images/scene/bird-swallow.webp  8 fotogramas de 32×32 (golondrina)
 *   public/images/scene/bird-stork.webp    8 fotogramas de 64×64 (cigüeña blanca)
 *   public/images/scene/river-rocks.webp   6 piedras de 24×24
 *
 * Uso: node scripts/assets/make-scene-sprites.mjs
 *
 * Las aves miran hacia arriba y son simétricas: se dibuja solo la mitad derecha
 * y se refleja. Comparten con el pato de la escena (duck-model.ts) los blancos,
 * las sombras gris azulado, el naranja del pico y las formas rechonchas.
 * En la mitad, `x` es la distancia al eje del cuerpo e `y` crece hacia la cola.
 *
 * Las piedras se recortan de pond.webp para que el color y el sombreado sean los
 * mismos. Todo sale sin pérdida y con alfa 0 o 255.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  addOutline,
  createCanvas,
  isInPolygon,
  parseHex,
  projectOnSegment,
} from "./pixel-canvas.mjs";

const IMAGES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../public/images",
);

// ---------------------------------------------------------------- Lienzo ---

/** Quita los píxeles sueltos (un vecino opaco como mucho) que deja el rasterizado. */
function removeSpurs(canvas) {
  const spurs = [];
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const neighbours = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
      if (canvas.get(x, y) && neighbours.filter(([nx, ny]) => canvas.get(nx, ny)).length < 2) {
        spurs.push([x, y]);
      }
    }
  }
  for (const [x, y] of spurs) canvas.set(x, y, null);
}

/** Une los fotogramas en una tira horizontal y la guarda en webp sin pérdida. */
async function saveStrip(frames, fileName) {
  const { width, height } = frames[0];
  const stripWidth = width * frames.length;
  const pixels = Buffer.alloc(stripWidth * height * 4);
  frames.forEach((frame, index) => {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const color = frame.get(x, y);
        if (color) pixels.set([...color, 255], (y * stripWidth + index * width + x) * 4);
      }
    }
  });
  const target = path.join(IMAGES_DIR, "scene", fileName);
  await sharp(pixels, { raw: { width: stripWidth, height, channels: 4 } })
    .webp({ lossless: true, effort: 6 })
    .toFile(target);
  console.log(`${fileName}: ${stripWidth}×${height}`);
}

// ------------------------------------------------------------- Geometría ---

/** Ancho interpolado en `y` a partir de una lista de [y, semiancho]. */
function widthAt(y, profile) {
  for (let i = 1; i < profile.length; i++) {
    const [y0, w0] = profile[i - 1];
    const [y1, w1] = profile[i];
    if (y >= y0 && y <= y1) return w0 + ((w1 - w0) * (y - y0)) / (y1 - y0);
  }
  return 0;
}

/**
 * Pinta un fotograma simétrico: `shade(x, y)` recibe el centro de cada píxel de
 * la mitad derecha y devuelve su color o `null`.
 */
function drawMirrored(size, outline, shade, { cleanSpurs = false } = {}) {
  const canvas = createCanvas(size, size);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < half; x++) {
      const color = shade(x + 0.5, y + 0.5);
      if (!color) continue;
      canvas.set(half + x, y, color);
      canvas.set(half - 1 - x, y, color);
    }
  }
  if (cleanSpurs) removeSpurs(canvas);
  addOutline(canvas, outline);
  return canvas;
}

// ------------------------------------------------------------ Golondrina ---

const SWALLOW = {
  outline: parseHex("#151a30"),
  edge: parseHex("#a9c8ee"), // filo de ataque, lo que la separa del fondo negro
  light: parseHex("#5f8fd6"),
  base: parseHex("#3a62ad"),
  dark: parseHex("#28427f"),
  flight: parseHex("#33456f"), // plumas de vuelo, más apagadas
  forehead: parseHex("#ea580c"), // naranjas y blancos del pato
  beak: parseHex("#8d9aa8"),
  eye: parseHex("#11161f"),
  spot: parseHex("#e2e8f0"),
};

/**
 * Ciclo de aleteo. `span` = x de la punta, `tip` = y de la punta,
 * `wrist` = [x, y] de la muñeca, `chord` = anchura del ala, `fork` = apertura
 * de la cola. 0 planeo, 1-3 bajada, 4 máximo pliegue, 5-7 subida.
 */
const SWALLOW_CYCLE = [
  { span: 15.0, tip: 14.5, wrist: [6.5, 8.6], chord: 5.6, fork: 4.6 },
  { span: 14.2, tip: 12.0, wrist: [6.6, 8.0], chord: 5.6, fork: 4.4 },
  { span: 12.2, tip: 14.5, wrist: [6.0, 8.6], chord: 5.2, fork: 4.0 },
  { span: 9.6, tip: 18.0, wrist: [5.2, 9.4], chord: 4.6, fork: 3.6 },
  { span: 7.6, tip: 20.5, wrist: [4.5, 10.2], chord: 4.2, fork: 3.4 },
  { span: 9.2, tip: 20.0, wrist: [5.0, 9.8], chord: 4.4, fork: 3.6 },
  { span: 11.6, tip: 18.5, wrist: [5.6, 9.2], chord: 4.8, fork: 4.0 },
  { span: 13.8, tip: 16.5, wrist: [6.2, 8.8], chord: 5.2, fork: 4.4 },
];

function drawSwallow({ span, tip, wrist, chord, fork }) {
  const shoulder = [0, 10.6];
  const wingTip = [span, tip];
  // Borde de salida: la mano se afila hasta la punta y el brazo conserva la cuerda.
  const wing = [
    shoulder,
    wrist,
    [(wrist[0] + span) / 2 + 0.6, (wrist[1] + tip) / 2 - 0.6],
    wingTip,
    [(wrist[0] + span) / 2 - 0.8, (wrist[1] + tip) / 2 + chord * 0.45],
    [wrist[0] - 1.2, wrist[1] + chord],
    [0, 10.6 + chord + 0.8],
  ];
  const tail = [
    [0, 17],
    [1.8, 17],
    [fork - 0.9, 22],
    [fork + 1.3, 28],
    [fork + 0.3, 28],
    [1.9, 24.4],
    [0, 22.8],
  ];
  // Cabeza grande y cuerpo redondo, con las proporciones del pato.
  const body = [
    [4, 1.2],
    [5, 2.2],
    [6, 2.8],
    [8, 2.8],
    [9.5, 2.4],
    [12, 3.4],
    [14, 3.2],
    [17, 2.2],
    [20, 1.2],
  ];

  return drawMirrored(32, SWALLOW.outline, (x, y) => {
    if (x < 1 && y > 2 && y < 4) return SWALLOW.beak;
    const bodyWidth = widthAt(y, body);
    if (x < bodyWidth) {
      if (y < 5 && x < 2) return SWALLOW.forehead;
      if (x > 2 && y > 6 && y < 7) return SWALLOW.eye;
      // Volumen: brillo en coronilla y lomo, sombra en el costado y la nuca.
      if (y > 9 && y < 10) return SWALLOW.dark;
      if (x > bodyWidth - 1 && y > 10) return SWALLOW.dark;
      if (x < 1 && y > 11 && y < 14) return SWALLOW.edge;
      return x < 1 && y < 18 ? SWALLOW.light : SWALLOW.base;
    }
    if (isInPolygon(x, y, wing)) {
      const depth = Math.min(
        projectOnSegment(x, y, shoulder, wrist).distance,
        projectOnSegment(x, y, wrist, wingTip).distance,
      );
      if (!isInPolygon(x, y - 1, wing)) return SWALLOW.edge;
      if (depth < chord * 0.45) return SWALLOW.base;
      return x > wrist[0] ? SWALLOW.dark : SWALLOW.flight;
    }
    if (isInPolygon(x, y, tail)) {
      if (x > 1 && x < 2 && y > 21 && y < 22) return SWALLOW.spot;
      return isInPolygon(x + 1, y, tail) ? SWALLOW.dark : SWALLOW.light;
    }
    return null;
  });
}

// --------------------------------------------------------------- Cigüeña ---

const STORK = {
  outline: parseHex("#2b303b"),
  bright: parseHex("#ffffff"),
  white: parseHex("#f1f5fa"),
  shade: parseHex("#d5dee8"),
  deep: parseHex("#8d9aa8"),
  feather: parseHex("#262b37"), // negro levantado para que se lea sobre #0a0a0a
  featherLight: parseHex("#485062"),
  orange: parseHex("#f97316"),
  orangeDark: parseHex("#ea580c"),
  eye: parseHex("#11161f"),
};

/**
 * Mismo criterio que la golondrina, con un aleteo más contenido: la cigüeña
 * apenas pliega la muñeca y abre los «dedos» (`spread`, en grados) al subir.
 */
const STORK_CYCLE = [
  { span: 29.8, tip: 22.0, wrist: [15.0, 17.5], chord: 11.0, spread: 15 },
  { span: 29.2, tip: 19.5, wrist: [15.0, 16.8], chord: 11.0, spread: 13 },
  { span: 26.6, tip: 21.0, wrist: [14.0, 17.4], chord: 10.2, spread: 14 },
  { span: 23.0, tip: 24.0, wrist: [12.6, 18.2], chord: 9.4, spread: 16 },
  { span: 20.4, tip: 27.0, wrist: [11.4, 18.8], chord: 8.8, spread: 17 },
  { span: 22.2, tip: 27.0, wrist: [12.0, 18.6], chord: 9.0, spread: 18 },
  { span: 25.6, tip: 25.6, wrist: [13.2, 18.2], chord: 9.6, spread: 17 },
  { span: 28.8, tip: 23.8, wrist: [14.4, 17.8], chord: 10.4, spread: 16 },
];

function drawStork({ span, tip, wrist, chord, spread }) {
  const shoulder = [0, 20];
  const handAngle = Math.atan2(tip - wrist[1], span - wrist[0]);
  const handLength = Math.hypot(tip - wrist[1], span - wrist[0]);
  const alongHand = (ratio, back) => [
    wrist[0] + Math.cos(handAngle) * handLength * ratio - Math.sin(handAngle) * back,
    wrist[1] + Math.sin(handAngle) * handLength * ratio + Math.cos(handAngle) * back,
  ];
  // Palma: del cuerpo a algo más de media mano. De ahí salen los dedos.
  const palmFront = alongHand(0.62, 0);
  const palm = [
    shoulder,
    wrist,
    palmFront,
    alongHand(0.6, chord * 0.62),
    alongHand(0.1, chord * 0.98),
    [0, 20 + chord + 1],
  ];
  // Cinco dedos en abanico, más cortos cuanto más atrás.
  const fingers = [0, 1, 2, 3, 4].map((i) => {
    const from = alongHand(0.5 - i * 0.05, 0.9 + i * chord * 0.14);
    const angle = handAngle + (i * spread * Math.PI) / 180;
    const length = handLength * (0.5 - i * 0.035);
    return [from, [from[0] + Math.cos(angle) * length, from[1] + Math.sin(angle) * length]];
  });
  // Cabeza y tronco rechonchos, como los del pato.
  const body = [
    [14, 1.8],
    [18, 2.2],
    [21, 3.8],
    [24, 4.8],
    [29, 4.8],
    [33, 3.8],
    [37, 2.6],
    [41, 4.2],
    [42, 3.6],
  ];
  const head = [
    [9, 1.8],
    [10, 2.7],
    [13, 2.8],
    [14, 2.4],
    [15, 1.8],
  ];
  // Motas de plumaje, como las del lomo del pato.
  const specks = ["1,24", "3,27", "0,30", "2,33"];

  const shade = (x, y) => {
    const headWidth = widthAt(y, head);
    // Pico naranja: 4 px en la base y 2 en la punta.
    if (y > 2 && y < 9 && x < (y > 6 ? 2 : 1)) return y < 4 || x > 1 ? STORK.orangeDark : STORK.orange;
    if (x < headWidth) {
      if (x > 2 && x < 3 && y > 11 && y < 13) return STORK.eye;
      return x < 2 ? STORK.bright : STORK.white;
    }
    const bodyWidth = widthAt(y, body);
    if (x < bodyWidth) {
      if (y > 15 && y < 16) return STORK.shade; // sombra de la cabeza en el cuello
      if (y > 37) return Math.floor(x) % 2 ? STORK.shade : STORK.white; // cola
      if (specks.includes(`${Math.floor(x)},${Math.floor(y)}`)) return STORK.shade;
      if (x > bodyWidth - 1) return y > 28 ? STORK.deep : STORK.shade;
      return x < 3 && y < 30 ? STORK.bright : STORK.white;
    }
    // Patas juntas hacia atrás; el contorno rellena el hueco entre ellas.
    if (x > 1 && x < 2 && y > 41 && y < 54) return y > 50 ? STORK.orangeDark : STORK.orange;

    if (isInPolygon(x, y, palm)) {
      const arm = projectOnSegment(x, y, shoulder, wrist);
      const hand = projectOnSegment(x, y, wrist, palmFront);
      const onHand = hand.distance < arm.distance;
      const depth = Math.min(arm.distance, hand.distance);
      // Coberteras blancas delante; plumas de vuelo negras detrás y en la mano.
      const coverts = chord * (onHand ? 0.5 * (1 - hand.t) : 0.54);
      if (depth < coverts) {
        if (depth > coverts - 1.2) return STORK.shade;
        return STORK.white;
      }
      if (!onHand && depth < coverts + 1) return STORK.deep;
      return Math.floor(x) % 3 === 0 ? STORK.featherLight : STORK.feather;
    }
    for (const [from, to] of fingers) {
      if (projectOnSegment(x, y, from, to).distance < 0.85) {
        return isInPolygon(x, y - 1, palm) ? STORK.feather : STORK.featherLight;
      }
    }
    return null;
  };
  return drawMirrored(64, STORK.outline, shade, { cleanSpurs: true });
}

// --------------------------------------------------------------- Piedras ---

const ROCK_FRAME = 24;
const POND_SCALE = 4; // cada píxel de arte ocupa 4×4 en pond.webp
const ROCK_OUTLINE = parseHex("#3b3130");
const ROCK_SHADOW = parseHex("#514846");

/**
 * Piedras elegidas en pond.webp: elipse en píxeles de arte. `phase` gira los
 * tres lóbulos que rompen la elipse, para que ninguna quede como una bola.
 */
const ROCKS = [
  { cx: 194.6, cy: 109.6, rx: 7.4, ry: 6.8, phase: 1.6 },
  { cx: 15.4, cy: 50.4, rx: 7.8, ry: 6.8, phase: 0.8 },
  { cx: 18, cy: 106.6, rx: 8.2, ry: 6, phase: 2.6 },
  { cx: 71.8, cy: 143, rx: 6.2, ry: 6.2, phase: 4 },
  { cx: 133.9, cy: 47.3, rx: 6.4, ry: 6.6, phase: 3.2 },
  { cx: 200, cy: 49, rx: 3.8, ry: 3.4, phase: 5 },
];

async function cutRocks() {
  const { data, info } = await sharp(path.join(IMAGES_DIR, "pond.webp"))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  // Se lee el centro de cada bloque para esquivar los bordes suavizados.
  const samplePond = (x, y) => {
    const offset = ((y * POND_SCALE + 2) * info.width + x * POND_SCALE + 2) * 4;
    return [...data.subarray(offset, offset + 4)];
  };

  return ROCKS.map(({ cx, cy, rx, ry, phase }) => {
    const canvas = createCanvas(ROCK_FRAME, ROCK_FRAME);
    const left = Math.round(cx) - ROCK_FRAME / 2;
    const top = Math.round(cy) - ROCK_FRAME / 2;
    for (let y = 0; y < ROCK_FRAME; y++) {
      for (let x = 0; x < ROCK_FRAME; x++) {
        const dx = (left + x + 0.5 - cx) / rx;
        const dy = (top + y + 0.5 - cy) / ry;
        const radius = 1 + 0.05 * Math.cos(3 * Math.atan2(dy, dx) + phase);
        if (Math.hypot(dx, dy) > radius) continue;
        const [r, g, b, alpha] = samplePond(left + x, top + y);
        // Agua, espuma, arena o hueco: no es piedra, se cubre con su sombra.
        const isRock = alpha > 200 && Math.max(r, g, b) - Math.min(r, g, b) < 30 && r < 165 && r >= g;
        canvas.set(x, y, isRock ? [r, g, b] : ROCK_SHADOW);
      }
    }
    addOutline(canvas, ROCK_OUTLINE);
    return canvas;
  });
}

// ------------------------------------------------------------- Ejecución ---

await saveStrip(SWALLOW_CYCLE.map(drawSwallow), "bird-swallow.webp");
await saveStrip(STORK_CYCLE.map(drawStork), "bird-stork.webp");
await saveStrip(await cutRocks(), "river-rocks.webp");
