/**
 * Genera el paisaje de la ficha de un proyecto: su mismo sitio del Hero visto de cerca. Lo pintan los pinceles
 * del Hero (grove.ts y grove-plots.ts) con `zoom`, así que la losa, la manta y la balsa son las mismas.
 *
 *   plot-{slab,blanket,raft}.webp         claro de hierba y suelo; en la balsa, también el agua
 *   plot-{slab,blanket,raft}-front.webp   lo que va encima de la captura
 *   stop-{slab,blanket,raft}-{wide,tall}-{a,b}.webp y -front   paradas de la senda, para las demás capturas
 *   path-{slab,blanket,raft}.webp         senda que baja junto al texto; se repite a lo alto
 *   plank.webp, plank-grain.webp          tablón con el nombre: los dos cantos, y la veta que va de uno a otro
 *   turf.webp                             hierba en penumbra; se repite en las dos direcciones
 *
 * Uso: node scripts/assets/make-plot-closeups.mjs
 *
 * Todo va a public/images/plots/, sin pérdida. Imprime dónde queda la captura dentro de cada dibujo: es lo que
 * lleva PLOT_ART en src/lib/project-plot.ts.
 */
import { mkdir } from "node:fs/promises";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

// Los pinceles son TypeScript y se importan sin extensión
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".")) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "public/images/plots");
const load = (name) => import(pathToFileURL(path.join(ROOT, "src/components/ui", `${name}.ts`)).href);
const { paintGrove } = await load("grove");
const { createGround } = await load("ground");
const { blendMax, createBrush, EARTH, GRASS, noise, noiseField, pack, SAND } = await load("terrain-brush");

const ZOOM = 2;
/** Píxeles de pantalla por píxel de arte con los que trabajan los pinceles */
const ART = 2;
/** Captura y tablón, en píxeles de arte */
const COVER = { width: 192, height: 120 };
const SIGN = { width: 150, height: 26, gap: 26 };
/** Hasta dónde baja la senda desde el pie de la captura */
const REACH = 150;
/** Lo que se repite de la senda, y de la hierba */
const PATH = { width: 104, height: 320 };
const TURF = 320;

const WATER = { foam: [214, 243, 232], shallow: [94, 196, 186], mid: [38, 132, 142], deep: [24, 92, 116], pit: [18, 74, 101] };

await mkdir(OUT, { recursive: true });

async function save(pixels, width, height, name) {
  const { size } = await sharp(Buffer.from(pixels.buffer), { raw: { width, height, channels: 4 } })
    .webp({ lossless: true, effort: 6 })
    .toFile(path.join(OUT, `${name}.webp`));
  console.log(`${name}.webp  ${width}×${height}  ${(size / 1024).toFixed(1)} KB`);
}

const words = (layer) => new Uint32Array(layer.pixels.buffer);
/** Pone `top` encima de `bottom`; aquí el suelo no tiene medias tintas */
const over = (bottom, top) => top.forEach((color, i) => color && (bottom[i] = color));

/** Agua de cerca: orilla de arena, espuma, bajío y, hacia dentro, manchas y reflejos. `depth` crece hacia dentro */
function waterColor(depth, x, y, patch, fine) {
  const checker = (x + y) % 2;
  // La hierba de la orilla, que se deshace hacia fuera
  if (depth < 0) {
    const bank = depth + 15 + (fine - 0.5) * 9 + (patch - 0.5) * 8;
    if (bank < 0 || (bank < 2 && checker)) return null;
    return GRASS[Math.max(0, Math.min(5, Math.round(bank / 3.6 + (noise(x, y, 8) - 0.5) * 1.6)))];
  }
  if (depth < 2) return EARTH[checker];
  if (depth < 5) return noise(x, y, 5) > 0.85 ? SAND[0] : EARTH[2 + checker];
  if (depth < 10) return SAND[noise(x, y, 6) > 0.9 ? 0 : checker ? 2 : 1];
  if (depth < 12) return noise(x, y, 7) < 0.2 ? WATER.shallow : WATER.foam;
  if (depth < 16) return WATER.shallow;
  if (depth < 18) return checker ? WATER.shallow : WATER.mid;
  // Mallas de luz, como las del río
  const web = Math.abs(patch - 0.5);
  if (web < 0.014 && fine > 0.35) return depth < 30 ? WATER.shallow : [58, 158, 166];
  if (depth < 27) return WATER.mid;
  if (depth < 30) return checker ? WATER.mid : WATER.deep;
  return web > 0.24 && (checker || web > 0.28) ? WATER.pit : WATER.deep;
}

function paintLagoon(ground, pool, exit, size = COVER, spread = 42) {
  const { cols, rows } = ground;
  const pixels = new Uint32Array(cols * rows);
  const [broad, middle, fine] = [30, 11, 4].map((scale, i) => noiseField(cols, rows, scale, 90 + i));
  const mesh = noiseField(cols, rows, 13, 97);
  const [cx, cy, hw, hh] = [pool.left + size.width / 2, pool.top + size.height / 2, size.width / 2 + spread, size.height / 2 + spread * 0.86];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const radius = Math.min(58, hw, hh);
      const [qx, qy] = [Math.abs(x - cx) - hw + radius, Math.abs(y - cy) - hh + radius];
      const bay = radius - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0);
      // El arroyo que sale por abajo
      const stream = exit && y > cy ? 34 - Math.abs(x - exit.x - Math.sin((y - exit.y) / 26) * 3) : -99;
      const depth = blendMax(bay, stream, 26) + (broad[i] - 0.5) * 18 + (middle[i] - 0.5) * 8 + (fine[i] - 0.5) * 2.5;
      const color = waterColor(depth, x, y, mesh[i], fine[i]);
      if (color) pixels[i] = pack(color);
    }
  }
  return pixels;
}

const places = {};
for (const [theme, keepsake] of [["slab", "stones"], ["blanket", "rackets"], ["raft"]]) {
  const pool = { left: 400, top: 400, width: COVER.width * ART, height: COVER.height * ART };
  const text = {
    left: pool.left + pool.width / 2 - (SIGN.width * ART) / 2,
    top: pool.top + pool.height + SIGN.gap * ART,
    width: SIGN.width * ART,
    height: SIGN.height * ART,
  };
  const neck = { x: pool.left + pool.width / 2, y: pool.top + pool.height + REACH * ART };
  const grove = paintGrove({ side: "left", pool, text, neck, kind: { theme, keepsake }, bay: theme === "raft" ? pool : undefined, zoom: ZOOM, isPrinted: true }, null, 8);
  const { ground, floor, rim } = grove;
  const at = { left: pool.left / ART - ground.left, top: pool.top / ART - ground.top };
  const base = words(ground);
  if (theme === "raft") over(base, paintLagoon(ground, at, { x: neck.x / ART - ground.left, y: neck.y / ART - ground.top }));
  over(base, words(floor));
  await save(base, ground.cols, ground.rows, `plot-${theme}`);
  await save(words(rim), rim.cols, rim.rows, `plot-${theme}-front`);
  places[theme] = { width: ground.cols, height: ground.rows, ...at };
}
console.log(JSON.stringify(places));

// Paradas: mismas medidas que STOP_SIZE y STOP_ART en src/lib/project-plot.ts
const STOPS = { wide: { width: 144, height: 90 }, tall: { width: 74, height: 128 } };
const STOP_MARGIN = 48;
for (const theme of ["slab", "blanket", "raft"]) {
  for (const [shape, size] of Object.entries(STOPS)) {
    for (const [look, seed] of [["a", 21], ["b", 47]]) {
      const pool = { left: 400, top: 400, width: size.width * ART, height: size.height * ART };
      const text = { left: pool.left + 40, top: pool.top + 40, width: pool.width - 80, height: pool.height - 80 };
      const { ground, floor, rim } = paintGrove({ side: "left", pool, text, kind: { theme }, bay: theme === "raft" ? pool : undefined, isPrinted: true }, null, seed);
      const at = { left: pool.left / ART - ground.left, top: pool.top / ART - ground.top };
      const base = words(ground);
      if (theme === "raft") over(base, paintLagoon(ground, at, null, size, 20));
      over(base, words(floor));
      const [width, height] = [size.width + STOP_MARGIN * 2, size.height + STOP_MARGIN * 2];
      const crop = (pixels) => Uint32Array.from({ length: width * height }, (_, i) => {
        const [x, y] = [(i % width) + at.left - STOP_MARGIN, Math.floor(i / width) + at.top - STOP_MARGIN];
        return x < 0 || y < 0 || x >= ground.cols || y >= ground.rows ? 0 : pixels[y * ground.cols + x];
      });
      await save(crop(base), width, height, `stop-${theme}-${shape}-${look}`);
      await save(crop(words(rim)), width, height, `stop-${theme}-${shape}-${look}-front`);
    }
  }
}

// Máscaras con las que se pinta cada captura al llegar a ella: 16 fotogramas en columna, del vacío a la captura entera
const REVEAL_FRAMES = 16;
for (const [shape, size] of Object.entries(STOPS)) {
  const [width, height] = [size.width / 2, size.height / 2];
  const [patch, grain] = [noiseField(width, height, 13, 5), noiseField(width, height, 3, 9)];
  // Brochazos en diagonal que avanzan de izquierda a derecha, con el borde comido
  const order = Float32Array.from({ length: width * height }, (_, i) => {
    const [x, y] = [i % width, Math.floor(i / width)];
    const stroke = Math.floor((y + x * 0.35) / 9);
    return x / width + ((stroke * 37) % 11) / 16 + patch[i] * 0.5 + grain[i] * 0.22;
  });
  const rank = new Float32Array(order.length);
  [...order.keys()].sort((a, b) => order[a] - order[b]).forEach((i, place) => (rank[i] = place / order.length));
  const sheet = Uint32Array.from({ length: width * height * REVEAL_FRAMES }, (_, i) => {
    const frame = Math.floor(i / (width * height));
    return rank[i % (width * height)] < frame / (REVEAL_FRAMES - 1) ? 0xffffffff : 0;
  });
  await save(sheet, width, height * REVEAL_FRAMES, `reveal-${shape}`);
}

/** Ruido que encaja consigo mismo al repetirse a lo alto */
function loopNoise(cols, rows, scale, seed) {
  const field = noiseField(cols, rows * 2, scale, seed);
  return Float32Array.from({ length: cols * rows }, (_, i) => {
    const t = Math.floor(i / cols) / rows;
    return field[i] * t + field[i + cols * rows] * (1 - t);
  });
}

async function makePath(theme, { width, height, bend = 0, name }) {
  const pixels = new Uint32Array(width * height);
  const brush = createBrush(pixels, width, height);
  // Lo que asoma por un extremo entra por el otro
  const around = (draw) => [-height, 0, height].forEach(draw);
  const [wide, middle, fine] = [22, 9, 4].map((scale, i) => loopNoise(width, height, scale, 60 + i));
  const mesh = loopNoise(width, height, 13, 97);
  // Recta con un leve vaivén, o serpenteando para el vuelo de la cámara
  const middleOf = (y) => width / 2 + Math.cos((y / height) * Math.PI * 2) * bend;
  const axis = (y) => middleOf(y) + Math.sin((y / height) * Math.PI * 2) * 6;

  if (theme !== "slab") {
    const half = theme === "raft" ? 34 : 19;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const depth = half - Math.abs(x - (theme === "raft" ? middleOf(y) + Math.sin((y / height) * Math.PI * 4) * 2 : axis(y))) + (wide[i] - 0.5) * 9 + (middle[i] - 0.5) * 6 + (fine[i] - 0.5) * 3;
        if (theme === "raft") {
          // La hierba de la orilla se acaba antes que el dibujo: si no, se vería el corte
          const color = waterColor(depth - Math.max(0, Math.abs(x - middleOf(y)) - 40) * 1.6, x, y, mesh[i], fine[i]);
          if (color) brush.set(x, y, color);
          continue;
        }
        if (depth < 0 || (depth < 1.5 && (x + y) % 2)) continue;
        const speck = noise(x, y, 5);
        brush.set(x, y, EARTH[speck > 0.965 ? 3 : depth < 1.5 ? 0 : depth < 5 || speck < 0.05 ? 1 : 2]);
      }
    }
  }
  if (theme === "slab") {
    // Pasaderas: lajas sueltas, cada una con la hierba comiéndole el pie
    const STEP = 32;
    for (let n = 0; n < height / STEP; n++) {
      const y = n * STEP + STEP / 2;
      const x = Math.round(axis(y) + (n % 2 ? 6 : -6) + (noise(n, 3) - 0.5) * 6);
      const [rx, ry] = [13 + noise(n, 4) * 4, 9.5 + noise(n, 5) * 2.5];
      around((shift) => {
        for (let oy = -ry; oy <= ry; oy++) for (let ox = -rx; ox <= rx; ox++) if (Math.hypot(ox / rx, oy / ry) <= 1) brush.set(Math.round(x + ox + 2), Math.round(y + shift + oy + 4), [13, 19, 20]);
        brush.pebble(x, y + shift, rx, ry);
        brush.pebble(x - 0.5, y + shift - 1, rx * 0.82, ry * 0.8);
        for (const side of [-1, 1]) if (noise(n, side + 9) > 0.35) brush.tuft(Math.round(x + side * (rx + 1)), Math.round(y + shift + 3), 4 + noise(n, side + 12) * 3);
      });
    }
  }
  for (let n = 0; n < height / 20; n++) {
    const y = n * 20 + Math.floor(noise(n, 31) * 14);
    const side = noise(n, 32) > 0.5 ? 1 : -1;
    const x = Math.round((theme === "raft" ? middleOf(y) : axis(y)) + side * (theme === "raft" ? 29 : (theme === "slab" ? 19 : 23) + noise(n, 33) * 10));
    around((shift) => {
      if (noise(n, 34) > 0.45) brush.tuft(x, y + shift, 4 + noise(n, 35) * 3);
      else brush.pebble(x, y + shift, 2.5 + noise(n, 36) * 3, 2.2 + noise(n, 36) * 2.4);
    });
  }
  await save(pixels, width, height, `${name}-${theme}`);
}
for (const theme of ["slab", "blanket", "raft"]) {
  await makePath(theme, { ...PATH, name: "path" });
  // Mismas medidas que en src/components/plot/flight-path.ts
  await makePath(theme, { width: 240, height: 640, bend: 52, name: "bend" });
}

{
  // Nubes para atravesar con la cámara: tres, una al lado de otra
  const [width, height, count] = [160, 100, 3];
  const sheet = new Uint32Array(width * count * height);
  for (let cell = 0; cell < count; cell++) {
    const [broad, fine] = [noiseField(width, height, 30, 140 + cell), noiseField(width, height, 9, 150 + cell)];
    const puffs = Array.from({ length: 7 }, (_, n) => ({ x: 34 + n * 15 + noise(n, cell, 7) * 8, y: 50 + (noise(n, cell, 8) - 0.5) * 26, r: 17 + noise(n, cell, 9) * 13 }));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const depth = Math.max(...puffs.map((puff) => puff.r - Math.hypot(x - puff.x, (y - puff.y) * 1.25))) + (broad[i] - 0.5) * 16 + (fine[i] - 0.5) * 9;
        if (depth < 0) continue;
        const alpha = depth < 3 ? 70 : depth < 7 ? 130 : depth < 12 ? 185 : 225;
        const [red, green, blue] = depth + (52 - y) * 0.25 > 12 ? [246, 250, 250] : [205, 222, 228];
        sheet[y * width * count + cell * width + x] = ((alpha << 24) | (blue << 16) | (green << 8) | red) >>> 0;
      }
    }
  }
  await save(sheet, width * count, height, "clouds");
}

{
  const SEAM = 36;
  const side = TURF + SEAM;
  const ground = createGround({ width: side * ART, height: side * ART, quiet: [], glades: [], night: 0 });
  const source = new Uint32Array(ground.paint({ x: 0, y: 0, width: side, height: side }).buffer);
  const tile = new Uint32Array(TURF * TURF);
  // Cada borde se deshace, píxel a píxel, en lo que hay justo al otro lado
  const wrap = (value, roll) => (value < SEAM && roll > value / SEAM ? value + TURF : value);
  for (let y = 0; y < TURF; y++) {
    for (let x = 0; x < TURF; x++) {
      tile[y * TURF + x] = source[wrap(y, noise(x >> 1, y >> 1, 72)) * side + wrap(x, noise(x >> 1, y >> 1, 71))];
    }
  }
  await save(tile, TURF, TURF, "turf");
}

{
  // Una tabla con las puntas serradas y cuatro clavos. La veta corre a lo largo: el tramo del centro se repite sin que se note
  const [width, height] = [48, 26];
  const WOOD = [[59, 36, 20], [142, 101, 62], [178, 134, 86], [196, 152, 101], [207, 164, 112], [226, 189, 140]];
  const plank = new Uint32Array(width * height);
  const { set } = createBrush(plank, width, height);
  for (let y = 0; y < height; y++) {
    const [left, right] = [Math.floor(noise(y >> 2, 1, 81) * 2.4), width - 1 - Math.floor(noise(y >> 2, 2, 81) * 2.4)];
    const row = noise(1, y, 82);
    for (let x = left; x <= right; x++) {
      const inEnd = x < 15 || x > width - 16;
      const isEdge = y === 0 || y === height - 1 || x === left || x === right;
      const knot = inEnd && noise(x >> 2, y, 83) > 0.86;
      const tone = y === 1 ? 5 : y >= height - 3 ? 1 : row > 0.88 || knot ? 2 : row > 0.45 ? 3 : 4;
      set(x, y, WOOD[isEdge ? 0 : x === left + 1 ? 5 : x === right - 1 ? 1 : tone]);
    }
  }
  for (const x of [5, width - 7]) for (const y of [5, height - 8]) for (const [ox, oy, color] of [[0, 0, [222, 222, 214]], [1, 0, [120, 116, 112]], [0, 1, [120, 116, 112]], [1, 1, [70, 62, 58]]]) set(x + ox, y + oy, color);
  await save(plank, width, height, "plank");
  await save(Uint32Array.from({ length: height }, (_, y) => plank[y * width + 24]), 1, height, "plank-grain");
}
