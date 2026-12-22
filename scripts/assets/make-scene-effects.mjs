/**
 * Genera los efectos pequeños de la familia de patos, dibujados celda a celda:
 *
 *   heart.webp  7×6   corazón
 *   zzz.webp    6×6   una sola «z» de sueño, con sombra
 *   drop.webp   4×4   gota vista desde arriba, con los azules del estanque
 *
 * Uso: node scripts/assets/make-scene-effects.mjs
 *
 * Van a public/images/scene/ y se muestran a 2 px CSS por píxel de arte.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, parseHex, saveCanvas } from "./pixel-canvas.mjs";

const SCENE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../public/images/scene",
);

/** Cada letra es un color de `colors`; el punto es transparente. */
const EFFECTS = {
  "heart.webp": {
    colors: { l: "#ffc2cc", b: "#fb6f86", d: "#d63f60" },
    rows: [
      ".bb.bb.",
      "blbbbbb",
      "blbbbbd",
      ".bbbbd.",
      "..bbd..",
      "...d...",
    ],
  },
  "zzz.webp": {
    colors: { w: "#f1f5fa", s: "#4a5a78" },
    rows: [
      "wwwww.",
      ".ssww.",
      "..wws.",
      ".wws..",
      "wwwww.",
      ".sssss",
    ],
  },
  "drop.webp": {
    colors: { w: "#ffffff", f: "#ccf7f0", m: "#8fd6cc", d: "#52a499" },
    rows: [
      ".ff.",
      "fwfm",
      "ffmd",
      ".md.",
    ],
  },
};

for (const [name, { colors, rows }] of Object.entries(EFFECTS)) {
  const canvas = createCanvas(rows[0].length, rows.length);
  rows.forEach((row, y) => {
    [...row].forEach((letter, x) => {
      if (letter !== ".") canvas.set(x, y, parseHex(colors[letter]));
    });
  });
  await saveCanvas(canvas, path.join(SCENE_DIR, name));
  console.log(`${name}: ${canvas.width}×${canvas.height}`);
}
