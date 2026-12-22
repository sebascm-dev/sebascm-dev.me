/**
 * Genera las piezas del río vertical que se recorre en el móvil:
 *
 *   board.webp    64×80  tablón de proyecto en nueve trozos (32×40 px de arte ya ampliados a 2×).
 *                        Esquinas de 16 px; se usa con `border-image` (ver .journey-board).
 *   mailbox.webp  26×30  buzón visto desde arriba, para el contacto del final
 *
 * Uso: node scripts/assets/make-scene-journey.mjs
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, noise, parseHex, saveCanvas } from "./pixel-canvas.mjs";

const SCENE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../public/images/scene");

/* --------------------------------------------------------------- Tablón */

// La misma madera que sign.webp
const WOOD = {
  outline: parseHex("#4a2f1a"),
  light: parseHex("#f7e3b4"),
  face: parseHex("#e9cd95"),
  grain: parseHex("#e2c388"),
  seam: parseHex("#d3ae6f"),
  shade: parseHex("#bd9154"),
  nail: parseHex("#5d6470"),
  gleam: parseHex("#c9d2dc"),
};
const [W, H] = [32, 40];
const small = createCanvas(W, H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    // Cantos mordidos: la silueta entra o sale un píxel según la tabla
    const bite = Math.floor(y / 8) % 2;
    const left = bite;
    const right = W - 1 - (1 - bite);
    const corner = (y === 0 || y === H - 1) && (x < 2 || x > W - 3);
    if (x < left || x > right || corner) continue;
    let color = WOOD.face;
    if (noise(Math.floor(x / 4), y, 3) > 0.86) color = WOOD.grain;
    // Una junta por trozo central: al repetirse, el panel parece hecho de tablas
    if (y === 23) color = noise(x, y, 5) > 0.25 ? WOOD.seam : WOOD.grain;
    if (y === 1) color = WOOD.light;
    if (y === H - 2 || y === H - 3) color = WOOD.shade;
    if (x === left || x === right || y === 0 || y === H - 1) color = WOOD.outline;
    small.set(x, y, color);
  }
}
for (const [x, y] of [[4, 4], [W - 6, 4], [4, H - 7], [W - 6, H - 7]]) {
  small.set(x, y, WOOD.gleam);
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) small.set(x + dx, y + dy, WOOD.nail);
}
const board = createCanvas(W * 2, H * 2);
for (let y = 0; y < H * 2; y++) for (let x = 0; x < W * 2; x++) board.set(x, y, small.get(x >> 1, y >> 1));

/* ---------------------------------------------------------------- Buzón */

const COLORS = {
  k: parseHex("#142a33"), d: parseHex("#0e7490"), c: parseHex("#22b8d3"), l: parseHex("#67e8f9"),
  w: parseHex("#f4f7f9"), g: parseHex("#c3ced8"), r: parseHex("#ef5b4c"), p: parseHex("#7a5228"), q: parseHex("#5b3b1d"),
};
/** Tapa redondeada vista desde arriba, con la bandera levantada y una carta asomando */
const MAILBOX = [
  "..........................",
  "......kkkkkkkkkkkk........",
  ".....kllllllllllllk.......",
  "....kllccccccccccclk......",
  "....klccccccccccccdk......",
  "....klccccccccccccdk.kk...",
  "....klccccccccccccdkkrrk..",
  "....klccccccccccccdkkrrrk.",
  "....klccccccccccccdkkrrrk.",
  "....klccccccccccccdkkrrk..",
  "....klccccccccccccdkkrk...",
  "....klccccccccccccdkgk....",
  "....klccccccccccccdkgk....",
  "....klccccccccccccdkkk....",
  "....kdccccccccccccdk......",
  "....kddddddddddddddk......",
  "....kkkkkkkkkkkkkkkk......",
  "....kdkwwwwwwwwwwkdk......",
  "....kdkwgwwwwwwgwkdk......",
  "....kdkwwgwwwwgwwkdk......",
  ".....kkwwwgwwgwwwkk.......",
  "......kwwwwrrwwwwk........",
  "......kwwwwwwwwwwk........",
  "......kkkkkkkkkkkk........",
  "..........kppk............",
  "..........kpqk............",
  "..........kpqk............",
  "..........kpqk............",
  "..........kkkk............",
  "..........................",
];
const mailbox = createCanvas(26, 30);
MAILBOX.forEach((row, y) => [...row].forEach((letter, x) => letter !== "." && mailbox.set(x, y, COLORS[letter])));

await saveCanvas(board, path.join(SCENE_DIR, "board.webp"));
await saveCanvas(mailbox, path.join(SCENE_DIR, "mailbox.webp"));
console.log("board.webp: 64×80 · mailbox.webp: 26×30");
