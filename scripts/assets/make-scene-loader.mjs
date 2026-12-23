/**
 * Genera src/components/ui/loader-sprites.ts: los dibujos de la pantalla de carga, incrustados en el
 * propio HTML para que se vean con el primer pintado, sin esperar a ninguna petición.
 *
 *   mother, duckling   tiras de 4 fotogramas andando hacia la derecha, sacadas de las hojas de sprites
 *   ground             hierba, flores y chinas del camino; se repite a lo ancho
 *   prints             huellas que deja la familia; se repite a lo ancho
 *
 * Uso: node scripts/assets/make-scene-loader.mjs   (antes, make-duck-sprites.mjs si cambia el pato)
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createCanvas, createRandom, noise } from "./pixel-canvas.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCENE_DIR = path.join(ROOT, "public/images/scene");
const OUT = path.join(ROOT, "src/components/ui/loader-sprites.ts");

/** Columna de la hoja que mira a la derecha y filas del paso (ver journey-family.ts) */
const EAST = 4;
const WALK = [2, 3, 4, 5];

const toUri = (buffer) => `data:image/webp;base64,${buffer.toString("base64")}`;

/** Los 4 fotogramas del paso en una tira, recortados a la caja que los contiene a todos */
async function walkStrip(name, cell) {
  const sheet = path.join(SCENE_DIR, `${name}-sheet.webp`);
  const frames = await Promise.all(
    WALK.map((row) =>
      sharp(sheet).extract({ left: EAST * cell, top: row * cell, width: cell, height: cell }).ensureAlpha().raw().toBuffer()
    )
  );
  const box = { left: cell, top: cell, right: 0, bottom: 0 };
  for (const frame of frames) {
    for (let i = 0; i < cell * cell; i++) {
      if (!frame[i * 4 + 3]) continue;
      box.left = Math.min(box.left, i % cell);
      box.right = Math.max(box.right, (i % cell) + 1);
      box.top = Math.min(box.top, Math.floor(i / cell));
      box.bottom = Math.max(box.bottom, Math.floor(i / cell) + 1);
    }
  }
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  const cut = await Promise.all(
    frames.map((frame) =>
      sharp(frame, { raw: { width: cell, height: cell, channels: 4 } }).extract({ left: box.left, top: box.top, width, height }).png().toBuffer()
    )
  );
  const strip = await sharp({ create: { width: width * WALK.length, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(cut.map((input, i) => ({ input, left: i * width, top: 0 })))
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
  return { src: toUri(strip), width, height };
}

async function save(canvas) {
  const pixels = Buffer.alloc(canvas.width * canvas.height * 4);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const color = canvas.get(x, y);
      if (color) pixels.set([...color, 255], (y * canvas.width + x) * 4);
    }
  }
  const image = await sharp(pixels, { raw: { width: canvas.width, height: canvas.height, channels: 4 } }).webp({ lossless: true, effort: 6 }).toBuffer();
  return { src: toUri(image), width: canvas.width, height: canvas.height };
}

// Los tonos de src/components/ui/ground.ts, para que la hierba sea la misma que hay debajo
const SHADE = [28, 43, 39];
const BLADES = [[34, 54, 47], [40, 64, 54], [54, 87, 66], [70, 108, 75]];
const PATH = [[33, 38, 32], [40, 44, 36], [27, 32, 28]];
const PETALS = [[[196, 204, 198], [190, 154, 66]], [[196, 166, 74], [146, 98, 44]], [[178, 116, 136], [192, 172, 126]]];
const STONE = [[52, 60, 57], [74, 84, 79], [98, 108, 101]];

const TILE = 192;
const HEIGHT = 66;

/** Vaivén suave que casa consigo mismo al llegar al final del mosaico */
const wave = (x, phase) =>
  Math.sin((x / TILE) * Math.PI * 4 + phase) * 0.5 + Math.sin((x / TILE) * Math.PI * 10 + phase * 2.3) * 0.3 + Math.sin((x / TILE) * Math.PI * 22 + phase * 5) * 0.2;

function drawGround() {
  const canvas = createCanvas(TILE, HEIGHT);
  const random = createRandom(23);
  const wrap = (x) => ((Math.round(x) % TILE) + TILE) % TILE;
  // Lo que se sale por un lado entra por el otro: así no se nota la junta
  const set = (x, y, color) => canvas.set(wrap(x), Math.round(y), color);
  const middle = HEIGHT / 2;

  // Senda pisada por la que van, con el borde deshecho en granos, y manchas de hierba a los lados
  const edgeAt = (x, side) => 14.5 + wave(x, side > 0 ? 1.1 : 4.2) * 2.6;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < TILE; x++) {
      const side = Math.sign(y - middle) || 1;
      const inside = edgeAt(x, side) - Math.abs(y - middle);
      const checker = (x + y) % 2;
      const grain = noise(x, y, 7);
      if (inside > 2.5 || (inside > 0 && (checker || grain > 0.7)) || (inside > -1.5 && checker && grain > 0.6)) {
        set(x, y, grain > 0.93 ? PATH[1] : grain < 0.07 ? PATH[2] : PATH[0]);
      } else if (inside < -2) {
        const patch = wave(x + y * 1.7, 2) + wave(x - y * 2.4, 5.5) + 0.1;
        // Se deshacen hacia fuera, para que el dibujo no acabe en una raya
        const fade = Math.min(1, Math.min(y, HEIGHT - 1 - y) / 9);
        if (patch * fade > (checker ? 0.2 : 0.42)) set(x, y, SHADE);
      }
    }
  }

  // Matas vistas desde arriba: rosetas apretadas, más claras en las puntas
  const tuft = (x, y, size) => {
    const blades = 6 + Math.floor(random() * 3);
    const turn = random() * Math.PI * 2;
    for (let b = 0; b < blades; b++) {
      const angle = turn + (b / blades) * Math.PI * 2 + (random() - 0.5) * 0.5;
      const length = size * (0.7 + random() * 0.5);
      for (let step = 0; step <= length; step += 0.5) {
        const lit = Math.sin(angle) < 0.3;
        set(x + Math.cos(angle) * step, y + Math.sin(angle) * step, BLADES[step < length * 0.4 ? 0 : step < length * 0.8 ? 1 + (lit ? 1 : 0) : lit ? 3 : 2]);
      }
    }
  };
  for (const side of [-1, 1]) {
    const COUNT = 13;
    for (let i = 0; i < COUNT; i++) {
      const x = (i + random() * 0.8) * (TILE / COUNT);
      const away = random();
      tuft(x, middle + side * (edgeAt(x, side) + 2 + away * 9), 2 + random() * 1.6);
      if (random() < 0.5) tuft(x + 5, middle + side * (edgeAt(x + 5, side) + 1 + random() * 4), 1.6 + random());
    }
    for (let i = 0; i < 5; i++) {
      const x = (i + random() * 0.8) * (TILE / 5);
      const y = middle + side * (edgeAt(x, side) + 3 + random() * 9);
      const [petal, heart] = PETALS[Math.floor(random() * PETALS.length)];
      for (const [ox, oy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) set(x + ox, y + oy, petal);
      set(x, y, heart);
    }
    for (let i = 0; i < 4; i++) {
      const x = (i + random() * 0.8) * (TILE / 4) + 7;
      const y = middle + side * (edgeAt(x, side) - 0.5);
      for (const [ox, oy, tone] of [[0, -1, 2], [1, -1, 1], [-1, 0, 1], [0, 0, 1], [1, 0, 1], [2, 0, 0], [0, 1, 0], [1, 1, 0]]) set(x + ox, y + oy, STONE[tone]);
    }
  }
  return canvas;
}

/** Tres dedos hacia delante, alternando pie izquierdo y derecho */
function drawPrints() {
  const canvas = createCanvas(TILE, 20);
  const tone = [19, 23, 20];
  const step = 8;
  for (let i = 0; i < TILE / step; i++) {
    const x = i * step + 2;
    const y = i % 2 ? 6 : 13;
    for (const [ox, oy] of [[0, 0], [1, 0], [2, 0], [2, -1], [3, -2], [2, 1], [3, 2], [3, 0]]) canvas.set(x + ox, y + oy, tone);
  }
  return canvas;
}

const sprites = {
  mother: await walkStrip("duck", 56),
  duckling: await walkStrip("duckling", 42),
  ground: await save(drawGround()),
  prints: await save(drawPrints()),
};
const entries = Object.entries(sprites)
  .map(([name, { src, width, height }]) => `  ${name}: {\n    width: ${width},\n    height: ${height},\n    src: '${src}',\n  },`)
  .join("\n");
writeFileSync(
  OUT,
  `// Generado por scripts/assets/make-scene-loader.mjs: no se edita a mano.
// Medidas de un fotograma (o del mosaico entero), en píxeles de arte.

export const LOADER_SPRITES = {
${entries}
} as const
`
);
console.log(Object.entries(sprites).map(([name, { src, width, height }]) => `${name} ${width}×${height} ${src.length} B`).join("\n"));
