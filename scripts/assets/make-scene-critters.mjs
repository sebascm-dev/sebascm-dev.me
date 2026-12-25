/**
 * Genera los animales pequeños del escenario, vistos desde arriba y mirando al
 * norte. Cada hoja lleva sus fotogramas en horizontal, en celdas cuadradas:
 *
 *   fish.webp              16×16 · 4  carpa bajo el agua (ciclo de nado)
 *   fish-jump.webp         16×16 · 5  asoma, sale, punto más alto, cae, chapuzón
 *   frog.webp              16×16 · 5  sentada, croando, agazapada, saltando, nadando
 *   turtle.webp            20×20 · 5  ciclo de patas (0-3) y escondida (4)
 *   sparrow.webp           14×14 · 5  posado, picoteando, saltito, alas abiertas, recogidas
 *   butterfly-cyan.webp    10×10 · 4  abiertas, a medias, casi cerradas, a medias
 *   butterfly-amber.webp   10×10 · 4  igual, en ámbar
 *   butterfly-rose.webp    10×10 · 4  igual, en rosa; y -violet, -lemon y -white, las del picnic
 *
 * Uso: node scripts/assets/make-scene-critters.mjs [ruta-de-la-lámina.png]
 *
 * Van a public/images/scene/ y se muestran a 2 px CSS por píxel de arte. Con una
 * ruta como argumento guarda además una lámina ampliada para revisarlos.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { addOutline, createCanvas, parseHex } from "./pixel-canvas.mjs";

const SCENE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../public/images/scene",
);

/** Color con alfa propia (0..255); `parseHex` a secas es opaco. */
const withAlpha = (hex, alpha) => [...parseHex(hex), alpha];

/** Refleja media fila: los animales son simétricos y solo se dibuja la izquierda. */
const mirror = (half) => half + [...half].reverse().join("");

/**
 * Estampa filas de letras sobre el lienzo; el punto deja ver lo que haya debajo.
 * `flip` las refleja respecto al eje central de la celda.
 */
function stamp(canvas, rows, colors, { x = 0, y = 0, flip = false } = {}) {
  rows.forEach((row, dy) => {
    [...row].forEach((letter, dx) => {
      if (letter === ".") return;
      if (!colors[letter]) throw new Error(`Letra sin color: ${letter}`);
      const px = x + dx;
      canvas.set(flip ? canvas.width - 1 - px : px, y + dy, colors[letter]);
    });
  });
}

/** Fotograma simétrico: medias filas desde la altura `y`, con contorno opcional. */
function drawSymmetric(size, y, halves, colors, outline) {
  const canvas = createCanvas(size, size);
  for (const half of halves) {
    if (half.length !== size / 2) throw new Error(`Fila de ancho incorrecto: "${half}"`);
  }
  stamp(canvas, halves.map(mirror), colors, { y });
  if (outline) addOutline(canvas, outline);
  return canvas;
}

/* ------------------------------------------------------------------ Agua */

/** Espuma y gotas, con los tonos claros del estanque. */
const FOAM = {
  w: parseHex("#f1fffb"),
  f: parseHex("#ccf7f0"),
  m: withAlpha("#8fd6cc", 220),
  a: withAlpha("#8fd6cc", 110),
};

/* ----------------------------------------------------------------- Carpa */

/** Bajo el agua no hay contorno: bordes más transparentes que el lomo. */
const SUNKEN_FISH = {
  e: withAlpha("#f0541c", 155),
  o: withAlpha("#ff7420", 185),
  l: withAlpha("#ffa445", 205),
  f: withAlpha("#ff7a2c", 145),
};

const FISH_BODY = [
  ".......o",
  "......eo",
  "......ol",
  ".....eol",
  "....feol",
  "...ffeol",
  "...f.eol",
  "......ol",
  "......eo",
  "......eo",
  ".......e",
  "......fo",
  ".....fff",
  ".....ff.",
].map(mirror);

/** Desvío lateral de cada fila: la onda recorre el cuerpo y crece hacia la cola. */
const FISH_WAVE = [
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 2],
  [0, 0, 0, 0, 0, 0, 0, 0, -1, -1, -1, -1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, -1, -1, -2, -2, -2],
];

function drawFish(wave) {
  const canvas = createCanvas(16, 16);
  FISH_BODY.forEach((row, i) => stamp(canvas, [row], SUNKEN_FISH, { x: wave[i], y: i + 1 }));
  return canvas;
}

const LEAPING_FISH = {
  d: parseHex("#c4481f"),
  o: parseHex("#f5802f"),
  l: parseHex("#ffb45c"),
  h: parseHex("#fff0cf"),
  k: parseHex("#3a1a14"),
  t: parseHex("#ffa95e"),
  ...FOAM,
};
const FISH_OUTLINE = parseHex("#5a2418");

/** El pez lleva contorno; la espuma y las gotas se añaden después, sin él. */
function drawLeap(y, body, foam) {
  const canvas = drawSymmetric(16, y, body, LEAPING_FISH, body.length ? FISH_OUTLINE : null);
  stamp(canvas, foam, LEAPING_FISH);
  return canvas;
}

const LEAP_FRAMES = [
  // 0 · Asoma la cabeza en el centro de la primera salpicadura.
  drawLeap(
    5,
    [".......o", "......ol", "......kl", "......ol"],
    [
      "................",
      "................",
      ".....f....w.....",
      "................",
      "...f.......f....",
      "....m......m....",
      "...m........m...",
      "..f..........f..",
      "...m........m...",
      "...ffw....wff...",
      "....mffwwffm....",
      "......mmmm......",
      "...w.........f..",
    ],
  ),
  // 1 · Medio cuerpo fuera; la cola sigue dentro de la espuma.
  drawLeap(
    2,
    [".......o", "......ol", "......kl", ".....ool", "....tdol", "...ttdol", "...t.dol", "......ol", "......do"],
    [
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      ".w............f.",
      "....f......w....",
      "..f..m....m..f..",
      "....mff..ffm....",
      ".....wffffw.....",
      "...a..mmmm..a...",
      "......aaaa......",
    ],
  ),
  // 2 · Punto más alto: cuerpo entero, más ancho y con el brillo del sol.
  drawLeap(
    1,
    [
      ".......o",
      "......ol",
      ".....kol",
      ".....olh",
      "....tolh",
      "...ttdlh",
      "..tttdlh",
      "..t..dol",
      "......ol",
      "......do",
      ".......o",
      "......to",
      ".....ttt",
      "....tt..",
    ],
    [
      "................",
      "..f.............",
      ".............w..",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "..w.............",
      "............f...",
    ],
  ),
  // 3 · Cae: la cabeza ya ha entrado y levanta espuma por delante.
  drawLeap(
    4,
    ["......ol", ".....dol", "....tdol", "...ttdol", "...t..ol", "......do", ".......o", "......to", ".....ttt", "....tt.."],
    [
      ".....a.aa.a.....",
      "...f..mmmm..f...",
      "....mffwwffm....",
      "..w.ffwffwff....",
      "....mf....fm.w..",
      "...m........m...",
    ],
  ),
  // 4 · Chapuzón: solo la corona de espuma y las gotas que saltan.
  drawLeap(
    0,
    [],
    [
      "................",
      ".......f....w...",
      "..w.............",
      ".....mffm.......",
      "...mff..wfm..f..",
      "...f......fm....",
      "..mf..aa...f....",
      "..f..a..a..wm...",
      "..w..a..a...f...",
      "..mf..aa...ff...",
      "...f.......fm...",
      ".f.mfw...fwm....",
      ".....mfffm...w..",
      "................",
      "....w....f......",
    ],
  ),
];

/* ------------------------------------------------------------------ Rana */

const FROG = {
  d: parseHex("#3a7a2e"),
  g: parseHex("#5fab3a"),
  l: parseHex("#a5d95f"),
  y: parseHex("#ffd75a"),
  p: parseHex("#1a1a12"),
  s: parseHex("#b9c46a"),
  h: parseHex("#eef0b0"),
  // Lo que queda bajo el agua al nadar.
  u: withAlpha("#5fae4a", 100),
  ...FOAM,
};
const FROG_OUTLINE = parseHex("#17351f");

/** Cuerpo sentado sin el morro: al croar no se mueve, solo se hincha el saco. */
const FROG_SITTING = [
  "....yygg",
  "....ypgg",
  ".g..gggl",
  ".gg.gdgl",
  "..gggggl",
  "....gdgl",
  "..gggggl",
  ".ggldggl",
  ".ggldggg",
  "..ggdgdd",
  ".ggg....",
];

const FROG_FRAMES = [
  // 0 · Sentada: muslos plegados a los lados.
  drawSymmetric(16, 2, [".......g", ...FROG_SITTING], FROG, FROG_OUTLINE),
  // 1 · Croando: el saco sobresale por delante de la boca.
  drawSymmetric(16, 0, [".....shh", "....sshh", "....ssgg", ...FROG_SITTING], FROG, FROG_OUTLINE),
  // 2 · Agazapada: más corta y ancha, con todo recogido para saltar.
  drawSymmetric(
    16,
    4,
    [
      "......gg",
      "...yyggg",
      "...ypggl",
      "..gggdgl",
      ".g.ggggl",
      ".gggldgl",
      ".gglldgg",
      ".gggddgd",
      "..ggg...",
    ],
    FROG,
    FROG_OUTLINE,
  ),
  // 3 · Saltando: brazos adelante y patas traseras estiradas.
  drawSymmetric(
    16,
    1,
    [
      ".......g",
      "..g.yygg",
      "..ggypgg",
      "...ggggl",
      "....gdgl",
      ".....ggl",
      ".....dgl",
      "....gdgg",
      "...ggd.d",
      "...gg...",
      "....gg..",
      "....gg..",
      "...gg...",
      "..g.g...",
    ],
    FROG,
    FROG_OUTLINE,
  ),
  // 4 · Nadando: asoman ojos y lomo; las patas se adivinan bajo el agua.
  drawSymmetric(
    16,
    2,
    [
      "......aa",
      "....amgg",
      "...ayygg",
      "...aypgl",
      "..uuaggl",
      ".uu.mdgl",
      "....aggl",
      ".....mdg",
      "..uuu.mm",
      ".uu..u..",
      "..uu....",
      "...uu...",
      ".uuu....",
    ],
    FROG,
  ),
];

/* --------------------------------------------------------------- Tortuga */

const TURTLE = {
  b: parseHex("#6b4a26"),
  c: parseHex("#a87a3a"),
  l: parseHex("#d9ad5c"),
  r: parseHex("#8c6230"),
  s: parseHex("#8fb865"),
  h: parseHex("#c3dd8c"),
  p: parseHex("#1a1a12"),
};
const TURTLE_OUTLINE = parseHex("#2a2018");

/** Caparazón (medias filas): placas claras separadas por juntas oscuras. */
const TURTLE_SHELL = [
  ".......rrr",
  ".....rrccb",
  "....rccblb",
  "....cclbll",
  "...rcllbll",
  "...rbbbbll",
  "...rcclbbb",
  "...rcllbll",
  "...rcclbll",
  "....bbbbll",
  "....rccbbb",
  ".....rccbc",
  "......rrrr",
].map(mirror);

const TURTLE_HEAD = ["........hh", ".......hhh", ".......hph", ".......ssh"].map(mirror);

/** Patas izquierdas en tres posturas; las derechas son su reflejo. */
const TURTLE_LEGS = {
  front: {
    forward: { x: 2, y: 3, rows: ["hh..", "sss.", ".sss", "..ss"] },
    middle: { x: 1, y: 6, rows: ["hsss", "hsss", ".s.."] },
    back: { x: 1, y: 7, rows: ["..ss", ".sss", "hss.", "hh.."] },
  },
  rear: {
    forward: { x: 2, y: 13, rows: ["hsss", ".hss"] },
    middle: { x: 3, y: 14, rows: ["..ss", "hss.", "hs.."] },
    back: { x: 4, y: 15, rows: [".ss", "ss.", "hs.", "h.."] },
  },
};

function drawTurtle(pose) {
  const canvas = createCanvas(20, 20);
  if (pose) {
    const { left, right, tail } = pose;
    stamp(canvas, TURTLE_HEAD, TURTLE, { y: 1 });
    stamp(canvas, ["s", "s"], TURTLE, { x: tail, y: 17 });
    for (const [side, flip] of [[left, false], [right, true]]) {
      const front = TURTLE_LEGS.front[side[0]];
      const rear = TURTLE_LEGS.rear[side[1]];
      stamp(canvas, front.rows, TURTLE, { ...front, flip });
      stamp(canvas, rear.rows, TURTLE, { ...rear, flip });
    }
  }
  stamp(canvas, TURTLE_SHELL, TURTLE, { y: 4 });
  addOutline(canvas, TURTLE_OUTLINE);
  // Escondida: solo el hueco oscuro del cuello y la punta del hocico.
  if (!pose) stamp(canvas, ["pssp"], TURTLE, { x: 8, y: 4 });
  return canvas;
}

/** Marcha en diagonal: cada pata delantera avanza con la trasera contraria. */
const TURTLE_FRAMES = [
  drawTurtle({ left: ["forward", "back"], right: ["back", "forward"], tail: 9 }),
  drawTurtle({ left: ["middle", "middle"], right: ["middle", "middle"], tail: 9 }),
  drawTurtle({ left: ["back", "forward"], right: ["forward", "back"], tail: 10 }),
  drawTurtle({ left: ["middle", "middle"], right: ["middle", "middle"], tail: 10 }),
  drawTurtle(null),
];

/* --------------------------------------------------------------- Gorrión */

const SPARROW = {
  n: parseHex("#f0b04a"),
  g: parseHex("#b9b2a8"),
  c: parseHex("#a4532a"),
  w: parseHex("#f3e6cf"),
  b: parseHex("#b98149"),
  d: parseHex("#6e4426"),
  l: parseHex("#dcab6c"),
  p: parseHex("#1f1512"),
};
const SPARROW_OUTLINE = parseHex("#2b1a14");

const SPARROW_FRAMES = [
  // 0 · Posado: alas plegadas sobre el lomo, con la franja blanca.
  drawSymmetric(
    14,
    1,
    ["......n", ".....cg", "....pcg", "....wcg", "....wbb", "...wdlb", "...bdbl", "...dbdb", "....dbd", ".....db", ".....db", ".....d."],
    SPARROW,
    SPARROW_OUTLINE,
  ),
  // 1 · Picoteando: la cabeza baja se ve más corta y la cola se abre.
  drawSymmetric(
    14,
    3,
    ["......n", ".....cg", "....wcc", "...wdbb", "...bdlb", "...dbdl", "....dbd", ".....db", "....ddb", "....d.d"],
    SPARROW,
    SPARROW_OUTLINE,
  ),
  // 2 · Saltito: alas entreabiertas.
  drawSymmetric(
    14,
    1,
    ["......n", ".....cg", "....pcg", "....wcg", "...wbbb", "..wbdlb", ".bbdlbl", ".dd.bdb", "....dbd", ".....db", ".....db", ".....d."],
    SPARROW,
    SPARROW_OUTLINE,
  ),
  // 3 · Volando con las alas abiertas.
  drawSymmetric(
    14,
    1,
    ["......n", ".....cg", ".....cg", "..bbbbb", "bbllwbb", "ddwwwlb", "d.dddbl", "...d.bb", ".....bb", ".....db", "....ddb", "....d.d"],
    SPARROW,
    SPARROW_OUTLINE,
  ),
  // 4 · Volando con las alas recogidas hacia atrás.
  drawSymmetric(
    14,
    1,
    ["......n", ".....cg", ".....cg", "....bbb", "...blbb", "..blwlb", "..bw.bl", ".dd..bb", ".d...bb", ".....db", ".....db", ".....d."],
    SPARROW,
    SPARROW_OUTLINE,
  ),
];

/* ------------------------------------------------------------- Mariposas */

/** Sin contorno añadido: el borde oscuro ya forma parte del ala. */
const BUTTERFLY_POSES = [
  [1, ["...k.", "ee..b", "elmeb", "ellmb", ".emmb", "..emb", ".elmb", ".eme.", "..e.."]],
  [1, ["...k.", ".e..b", ".eleb", ".elmb", "..emb", "..emb", ".elmb", "..e.."]],
  [1, ["...k.", "....b", "...eb", "...ml", "...ml", "...em", "...mb", "...e."]],
];
const BUTTERFLY_CYCLE = [0, 1, 2, 1];

const BUTTERFLIES = {
  cyan: { e: "#0e8fb0", m: "#22d3ee", l: "#b5f6ff", b: "#0b2b3c", k: "#7fb9c6" },
  amber: { e: "#b8541a", m: "#fbab2c", l: "#ffe9a3", b: "#4a2817", k: "#c9a27a" },
  rose: { e: "#b03a68", m: "#f47ba6", l: "#ffd9e6", b: "#4a1f33", k: "#c98fa6" },
  violet: { e: "#5f46b0", m: "#a78bfa", l: "#e6ddff", b: "#2a2150", k: "#a294c9" },
  lemon: { e: "#a88a1c", m: "#f5dc4a", l: "#fff8bf", b: "#453a14", k: "#c4b67a" },
  white: { e: "#8fa3b0", m: "#e6eef2", l: "#ffffff", b: "#3a4650", k: "#a9b7bf" },
};

function drawButterfly(palette) {
  const colors = Object.fromEntries(
    Object.entries(palette).map(([letter, hex]) => [letter, parseHex(hex)]),
  );
  return BUTTERFLY_CYCLE.map((pose) => {
    const [y, halves] = BUTTERFLY_POSES[pose];
    return drawSymmetric(10, y, halves, colors);
  });
}

/* ---------------------------------------------------------------- Salida */

const SHEETS = {
  "fish.webp": FISH_WAVE.map(drawFish),
  "fish-jump.webp": LEAP_FRAMES,
  "frog.webp": FROG_FRAMES,
  "turtle.webp": TURTLE_FRAMES,
  "sparrow.webp": SPARROW_FRAMES,
  "butterfly-cyan.webp": drawButterfly(BUTTERFLIES.cyan),
  "butterfly-amber.webp": drawButterfly(BUTTERFLIES.amber),
  "butterfly-rose.webp": drawButterfly(BUTTERFLIES.rose),
  "butterfly-violet.webp": drawButterfly(BUTTERFLIES.violet),
  "butterfly-lemon.webp": drawButterfly(BUTTERFLIES.lemon),
  "butterfly-white.webp": drawButterfly(BUTTERFLIES.white),
};

/** Une los fotogramas en horizontal; respeta el alfa parcial, no como `saveCanvas`. */
function toSheet(frames) {
  const size = frames[0].width;
  const width = size * frames.length;
  const pixels = Buffer.alloc(width * size * 4);
  frames.forEach((frame, index) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const color = frame.get(x, y);
        if (!color) continue;
        const [r, g, b, alpha = 255] = color;
        pixels.set([r, g, b, alpha], (y * width + index * size + x) * 4);
      }
    }
  });
  return sharp(pixels, { raw: { width, height: size, channels: 4 } });
}

/** Lámina de revisión: cada hoja ×10 y a tamaño real (×2), sobre hierba y agua. */
async function saveProof(target) {
  const zoom = 10;
  const column = 1240;
  const layers = [];
  let top = 10;
  for (const frames of Object.values(SHEETS)) {
    const size = frames[0].width;
    const width = size * frames.length;
    const png = await toSheet(frames).png().toBuffer();
    const scale = (k) =>
      sharp(png).resize(width * k, size * k, { kernel: "nearest" }).png().toBuffer();
    const [large, real] = await Promise.all([scale(zoom), scale(2)]);
    for (const left of [10, column + 10]) {
      layers.push({ input: large, left, top }, { input: real, left: left + 1015, top });
    }
    top += size * zoom + 10;
  }
  const paint = (background) => ({ create: { width: column, height: top, channels: 4, background } });
  const water = await sharp(paint("#215a69")).png().toBuffer();
  await sharp({ create: { width: column * 2, height: top, channels: 4, background: "#1b2f1d" } })
    .composite([{ input: water, left: column, top: 0 }, ...layers])
    .png()
    .toFile(target);
}

for (const [name, frames] of Object.entries(SHEETS)) {
  await toSheet(frames)
    .webp({ lossless: true, effort: 6 })
    .toFile(path.join(SCENE_DIR, name));
  console.log(`${name}: ${frames[0].width}×${frames[0].height} · ${frames.length}`);
}

if (process.argv[2]) await saveProof(path.resolve(process.argv[2]));
