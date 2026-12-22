/**
 * Genera las piezas del río de proyectos, vistas desde arriba:
 *
 *   sign.webp  24×12  tablón clavado en la orilla, en tres piezas de 8×12:
 *                     extremo izquierdo · tramo que se repite · extremo derecho
 *
 * Uso: node scripts/assets/make-scene-river.mjs [ruta-de-la-lámina.png]
 *
 * Van a public/images/scene/ y se muestran a 2 px CSS por píxel de arte. Con una
 * ruta como argumento guarda además una lámina para revisarlos.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createCanvas, parseHex, saveCanvas } from "./pixel-canvas.mjs";

const SCENE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../public/images/scene",
);
const SIGN_FILE = path.join(SCENE_DIR, "sign.webp");

/** Estampa filas de letras; el punto deja ver lo que haya debajo. */
function stamp(canvas, rows, colors, offsetX = 0, offsetY = 0) {
  rows.forEach((row, y) => {
    [...row].forEach((letter, x) => {
      if (letter !== ".") canvas.set(x + offsetX, y + offsetY, colors[letter]);
    });
  });
}

/* --------------------------------------------------------------- Tablón */

const WOOD = {
  k: parseHex("#4a2f1a"), // contorno
  h: parseHex("#f7e3b4"), // canto iluminado
  b: parseHex("#e9cd95"), // cara, lisa para que se lea el texto
  v: parseHex("#dfbf84"), // veta suave
  s: parseHex("#bd9154"), // canto en sombra
  e: parseHex("#cfa768"), // testa serrada
  n: parseHex("#5d6470"), // clavo
  i: parseHex("#c9d2dc"), // brillo del clavo
};

/** Cada fila: izquierda | tramo | derecha. La veta solo toca los bordes. */
const SIGN_ROWS = [
  "..kkkkkk|kkkkkkkk|kkkkkk..",
  ".khhhhhh|hhhhhhhh|hhhhhhk.",
  ".kebinbb|bbvvvbbb|bbinbek.",
  "kebbnnbb|bbbbbbbb|bbnnbbek",
  "kebbbbbb|bbbbbbbb|bbbbbek.",
  "kebbbbbb|bbbbbbbb|bbbbbek.",
  ".kebbbbb|bbbbbbbb|bbbbbbek",
  ".kebbbbb|bbbbbbbb|bbbbbbek",
  "kebbinbb|bbbbbbbb|bbinbbek",
  "kebbnnbb|vbbbbbvv|bbnnbek.",
  ".kssssss|ssssssss|sssssk..",
  "..kkkkkk|kkkkkkkk|kkkkk...",
].map((row) => row.replaceAll("|", ""));

const sign = createCanvas(24, 12);
stamp(sign, SIGN_ROWS, WOOD);

/* --------------------------------------------------------------- Salida */

/** Recorta una zona de la hoja y la amplía sin suavizar. */
const crop = (file, left, width, height, zoom) =>
  sharp(file)
    .extract({ left, top: 0, width, height })
    .resize(width * zoom, height * zoom, { kernel: "nearest" })
    .png()
    .toBuffer();

/** Tablón montado a tamaño real, con el texto encima como lo pondrá el código. */
async function mountSign(middleCount) {
  const [left, middle, right] = await Promise.all([0, 8, 16].map((x) => crop(SIGN_FILE, x, 8, 12, 2)));
  const width = (middleCount + 2) * 16;
  const text = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="24"><text x="${width / 2}" y="16" text-anchor="middle" font-family="Arial" font-size="11" fill="#2b1a10">condadopadelacademy.com</text></svg>`,
  );
  const pieces = [left, ...Array(middleCount).fill(middle), right];
  return sharp({ create: { width, height: 24, channels: 4, background: "#00000000" } })
    .composite([...pieces.map((input, i) => ({ input, left: i * 16, top: 0 })), { input: text }])
    .png()
    .toBuffer();
}

/** Lámina: tablón de 6 y 8 tramos sobre hierba y casi negro. */
async function saveProof(target) {
  const layers = [
    { input: { create: { width: 600, height: 300, channels: 4, background: "#1b2f1d" } }, left: 0, top: 0 },
  ];
  for (const [row, count] of [6, 8].entries()) {
    const real = await mountSign(count);
    const width = (count + 2) * 16;
    const large = await sharp(real).resize(width * 3, 72, { kernel: "nearest" }).png().toBuffer();
    for (const left of [20, 620]) {
      layers.push({ input: real, left, top: 20 + row * 140 });
      layers.push({ input: large, left, top: 55 + row * 140 });
    }
  }
  await sharp({ create: { width: 1200, height: 300, channels: 4, background: "#0a0a0a" } })
    .composite(layers)
    .png()
    .toFile(target);
}

await saveCanvas(sign, SIGN_FILE);
console.log("sign.webp: 24×12");

if (process.argv[2]) await saveProof(path.resolve(process.argv[2]));
