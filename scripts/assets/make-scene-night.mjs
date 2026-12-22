/**
 * Genera el zorro y los dibujos del ambiente, vistos desde arriba:
 *
 *   fox.webp           32×32 · 6  mirando al norte: 0-3 andando, 4 alerta, 5 asustado
 *   leaf.webp           8×8  · 4  hoja que da vueltas en el aire
 *   moon-glint.webp    28×28 · 4  luna reflejada, partida por las ondas del estanque
 *   cloud-shadow.webp  320×200    sombra de nube (negro con alfa en tres escalones)
 *
 * Uso: node scripts/assets/make-scene-night.mjs [ruta-de-la-lámina.png]
 *
 * Van a public/images/scene/ y se muestran a 2 px CSS por píxel de arte.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { addOutline, createCanvas, noise, parseHex, saveCanvas, smoothNoise } from "./pixel-canvas.mjs";

const SCENE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../public/images/scene",
);

const withAlpha = (hex, alpha) => [...parseHex(hex), alpha];
const mirror = (half) => half + [...half].reverse().join("");

/** Estampa filas de letras; el punto deja ver lo que haya debajo. `flip` refleja en la celda. */
function stamp(canvas, rows, colors, x = 0, y = 0, flip = false) {
  rows.forEach((row, dy) => {
    [...row].forEach((letter, dx) => {
      if (letter === ".") return;
      if (!colors[letter]) throw new Error(`Letra sin color: ${letter}`);
      canvas.set(flip ? canvas.width - 1 - x - dx : x + dx, y + dy, colors[letter]);
    });
  });
}

/** Une los fotogramas en horizontal */
function toSheet(frames) {
  const { width, height } = frames[0];
  const sheet = createCanvas(width * frames.length, height);
  frames.forEach((frame, i) => {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) sheet.set(i * width + x, y, frame.get(x, y));
    }
  });
  return sheet;
}

/* ----------------------------------------------------------------- Zorro */

const FOX = {
  o: parseHex("#d9692a"), // pelo
  l: parseHex("#f0924a"), // lomo con luz
  d: parseHex("#a94a1e"), // costado en sombra
  w: parseHex("#f6e9d8"), // carrillos y punta de la cola
  g: parseHex("#d3bfa9"), // blanco en sombra
  k: parseHex("#3d2622"), // orejas y patas
  p: parseHex("#1c1210"), // hocico y ojos
};
const FOX_OUTLINE = parseHex("#2a1410");

/** Cabeza al andar (medias filas de 8): orejas en punta, con el extremo negro */
const HEAD_WALK = [
  ".......p",
  "......wo",
  "......wo",
  ".....woo",
  ".k...woo",
  ".kk.wpoo",
  ".dokwooo",
  "..doowol",
  "..wwoool",
  "...wwool",
  ".....dol",
].map(mirror);

/** En alerta: orejas tiesas hacia delante, por donde viene el ruido */
const HEAD_ALERT = [
  ".......p",
  "..k...wo",
  "..kk..wo",
  "..kok.wo",
  "..doowoo",
  "..doopoo",
  "..doowoo",
  "..woowol",
  "..wwoool",
  "...wwool",
  ".....dol",
].map(mirror);

/** Asustado: orejas echadas hacia atrás */
const HEAD_SCARED = [
  ".......p",
  "......wo",
  "......wo",
  ".....woo",
  "....wpoo",
  "....wooo",
  "...wwool",
  "...dwool",
  "..dodool",
  ".kod.dol",
  ".kk..dol",
].map(mirror);

const BODY = [
  "....dool",
  "....dool",
  "....dool",
  "....dool",
  ".....dol",
  ".....dol",
  "....dool",
  "....dool",
  "....dool",
  ".....doo",
].map(mirror);

/** Encogido: lomo arqueado, corto y ancho, sin patas a la vista */
const BODY_SCARED = [
  "....dool",
  "...dooll",
  "..dooool",
  "..dooool",
  "..dooool",
  "..ddoool",
  "...ddooo",
].map(mirror);

const TAIL = [
  "...do...",
  "..dool..",
  ".doooll.",
  ".doooll.",
  "ddooooll",
  "ddooooll",
  ".gwoolw.",
  ".ggwwww.",
  "..gwww..",
  "...gw...",
];
/** La cola se balancea al andar: desvío de cada fila */
const TAIL_SWAY = {
  left: [0, 0, 0, -1, -1, -1, -2, -2, -2, -3],
  middle: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  right: [0, 0, 0, 1, 1, 1, 2, 2, 2, 3],
};
/** Cola enroscada alrededor del costado, como la recoge un zorro con miedo */
const TAIL_SCARED = [
  "......ww..",
  ".....gwww.",
  ".....goow.",
  ".....dool.",
  ".....dool.",
  "....dooll.",
  "ddoooool..",
  ".ddoooo...",
];

/** Altura a la que asoma cada pata izquierda según el paso; las derechas se reflejan */
const PAWS = {
  front: { ahead: 11, under: 13, behind: 15 },
  rear: { ahead: 17, under: 19, behind: 21 },
};
const PAW = [".kk", ".kk", ".dk"];

function drawFox({ head = HEAD_WALK, left, right, tail }) {
  const canvas = createCanvas(32, 32);
  TAIL.forEach((row, i) => stamp(canvas, [row], FOX, 12 + TAIL_SWAY[tail][i], 21 + i));
  for (const [[front, rear], flip] of [[left, false], [right, true]]) {
    stamp(canvas, PAW, FOX, 9, PAWS.front[front], flip);
    stamp(canvas, PAW, FOX, 9, PAWS.rear[rear], flip);
  }
  stamp(canvas, BODY, FOX, 8, 12);
  stamp(canvas, head, FOX, 8, 1);
  addOutline(canvas, FOX_OUTLINE);
  return canvas;
}

function drawScaredFox() {
  const canvas = createCanvas(32, 32);
  stamp(canvas, BODY_SCARED, FOX, 8, 15);
  stamp(canvas, TAIL_SCARED, FOX, 15, 17);
  stamp(canvas, HEAD_SCARED, FOX, 8, 6);
  addOutline(canvas, FOX_OUTLINE);
  return canvas;
}

/** Trote en diagonal: cada pata delantera avanza con la trasera contraria */
const FOX_FRAMES = [
  drawFox({ left: ["ahead", "behind"], right: ["behind", "ahead"], tail: "left" }),
  drawFox({ left: ["under", "under"], right: ["under", "under"], tail: "middle" }),
  drawFox({ left: ["behind", "ahead"], right: ["ahead", "behind"], tail: "right" }),
  drawFox({ left: ["under", "under"], right: ["under", "under"], tail: "middle" }),
  drawFox({ head: HEAD_ALERT, left: ["ahead", "under"], right: ["ahead", "under"], tail: "middle" }),
  drawScaredFox(),
];

/* ------------------------------------------------------------------ Hoja */

const LEAF = {
  d: parseHex("#3f6b2c"),
  g: parseHex("#6f9c3a"),
  l: parseHex("#a9c653"),
  s: parseHex("#6b4a26"),
};
const LEAF_FRAMES = [
  ["........", "...g....", "..glg...", ".gglgd..", ".gglgd..", "..gld...", "...s....", "...s...."],
  ["........", "........", "...gl...", "..ggld..", "..gld...", "...ds...", "....s...", "........"],
  ["........", "........", "....l...", "...ld...", "...ld...", "...d....", "...s....", "........"],
  ["........", "........", "...lg...", "..dlgg..", "...dlg..", "...sd...", "...s....", "........"],
].map((rows) => {
  const canvas = createCanvas(8, 8);
  stamp(canvas, rows, LEAF);
  return canvas;
});

/* ------------------------------------------------------- Luna en el agua */

const MOON_RADIUS = 9;

/** Disco cortado en franjas: cada fila se desliza con la onda y algunas se pierden */
const MOON_FRAMES = [0, 1, 2, 3].map((frame) => {
  const canvas = createCanvas(28, 28);
  const phase = (frame / 4) * Math.PI * 2;
  for (let y = 0; y < 28; y++) {
    const dy = y - 13.5;
    if (Math.abs(dy) > MOON_RADIUS) continue;
    const wave = Math.sin(y * 1.15 + phase);
    if (Math.abs(dy) > 3 && wave < -0.72) continue;
    const half = Math.sqrt(MOON_RADIUS ** 2 - dy * dy) * (0.86 + wave * 0.16);
    const shift = Math.round(Math.sin(y * 0.8 + phase) * (0.4 + Math.abs(dy) * 0.16));
    for (let x = 0; x < 28; x++) {
      const dx = Math.abs(x - 13.5 - shift);
      if (dx > half) continue;
      canvas.set(x, y, dx > half - 1.6 ? withAlpha("#9fd3ea", 120) : withAlpha("#e8f6ff", 200));
    }
  }
  return canvas;
});

/* ------------------------------------------------------- Sombra de nube */

/** Tres escalones de alfa con el borde tramado: se lee como píxel y no como un desenfoque */
function drawCloudShadow() {
  const canvas = createCanvas(320, 200);
  const puffs = [[80, 112, 58], [132, 82, 62], [190, 92, 66], [244, 116, 52], [160, 128, 62]];
  const steps = [22, 42, 60];
  for (let y = 0; y < 200; y++) {
    for (let x = 0; x < 320; x++) {
      const inside = Math.max(...puffs.map(([cx, cy, r]) => 1 - Math.hypot(x - cx, (y - cy) * 1.15) / r));
      const depth = inside * 2.6 + (smoothNoise(x, y, 18, 7) - 0.5) * 0.9 + (noise(x, y, 3) - 0.5) * 0.22;
      const step = Math.min(steps.length, Math.ceil(depth * steps.length));
      if (step > 0) canvas.set(x, y, [0, 4, 10, steps[step - 1]]);
    }
  }
  return canvas;
}

/* ---------------------------------------------------------------- Salida */

const SHEETS = {
  "fox.webp": toSheet(FOX_FRAMES),
  "leaf.webp": toSheet(LEAF_FRAMES),
  "moon-glint.webp": toSheet(MOON_FRAMES),
  "cloud-shadow.webp": drawCloudShadow(),
};

for (const [name, canvas] of Object.entries(SHEETS)) {
  await saveCanvas(canvas, path.join(SCENE_DIR, name));
  console.log(`${name}: ${canvas.width}×${canvas.height}`);
}

/** Lámina: cada tira ampliada y a tamaño real, sobre hierba y sobre agua */
if (process.argv[2]) {
  const layers = [];
  const zoomed = (name, zoom) => {
    const { width, height } = SHEETS[name];
    return sharp(path.join(SCENE_DIR, name))
      .resize(width * zoom, height * zoom, { kernel: "nearest" })
      .png()
      .toBuffer();
  };
  layers.push({ input: await zoomed("fox.webp", 7), left: 0, top: 0 });
  layers.push({ input: await zoomed("fox.webp", 2), left: 20, top: 240 });
  layers.push({ input: await zoomed("leaf.webp", 8), left: 440, top: 240 });
  layers.push({ input: await zoomed("leaf.webp", 2), left: 720, top: 240 });
  layers.push({ input: await zoomed("moon-glint.webp", 5), left: 0, top: 330 });
  layers.push({ input: await zoomed("moon-glint.webp", 2), left: 600, top: 330 });
  layers.push({ input: await zoomed("cloud-shadow.webp", 2), left: 700, top: 500 });
  const water = { create: { width: 1344, height: 170, channels: 4, background: "#204a6a" } };
  await sharp({ create: { width: 1344, height: 900, channels: 4, background: "#3f7a3c" } })
    .composite([{ input: water, left: 0, top: 320 }, ...layers])
    .png()
    .toFile(path.resolve(process.argv[2]));
}
