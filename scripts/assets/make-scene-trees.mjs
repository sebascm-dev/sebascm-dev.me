/**
 * Genera los árboles del claro del Hero, en vista cenital y a 2 px de pantalla por píxel:
 *
 *   tree-pine.webp     72×72   pino: ramas en estrella, piso sobre piso
 *   tree-olive.webp    72×72   olivo de hoja plateada, con aceitunas
 *   tree-orange.webp   64×64   naranjo cargado de naranjas
 *   tree-*-near.webp   al doble, con más ramas y hojas: los mismos árboles vistos desde la ficha del proyecto
 *
 * Uso: node scripts/assets/make-scene-trees.mjs
 *
 * Todo va a public/images/scene/, sin pérdida y con alfa 0 o 255. La luz viene de arriba a la izquierda,
 * como en el resto de la escena, y las hojas se pintan igual que las del árbol de la cigüeña.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { addOutline, createCanvas, createRandom, drawLine, parseHex, saveCanvas, smoothNoise } from "./pixel-canvas.mjs";

const SCENE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../public/images/scene");
const TAU = Math.PI * 2;
/** Dirección de la luz: arriba a la izquierda. */
const LIGHT_ANGLE = -Math.PI * 0.72;

const palette = (...colors) => colors.map(parseHex);
const PINE = palette("#16282d", "#1d3a3d", "#265048", "#2f6652", "#43805a", "#639a62");
const OLIVE = palette("#22312f", "#34493f", "#4c6553", "#6b8469", "#8fa386", "#b7c4a8");
const FRUIT = palette("#1f1a2b", "#372c47", "#66557a");
const CITRUS = palette("#1c3330", "#25493c", "#2f6143", "#3f7a45", "#5b9548", "#86b354");
const ORANGE = palette("#8a3d16", "#d9691c", "#f28c28", "#ffc15e");
const BARK = palette("#33241f", "#5c4433", "#7f6248");
const OUTLINE = { pine: parseHex("#141f25"), olive: parseHex("#1a2528"), orange: parseHex("#1b2a2a") };

const tone = (colors, level) => colors[Math.max(0, Math.min(colors.length - 1, Math.round(level)))];
/** 1 si el ángulo mira a la luz, -1 si le da la espalda. */
const lightAt = (angle) => Math.cos(angle - LIGHT_ANGLE);

function forEachCell(canvas, visit) {
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) visit(x, y);
}

/** Hoja apuntada hacia fuera, más oscura en la raíz y en un canto. */
function drawLeaf(canvas, cx, cy, angle, length, width, colors, level) {
  const reach = Math.ceil(length / 2) + 1;
  for (let y = Math.floor(cy - reach); y <= cy + reach; y++) {
    for (let x = Math.floor(cx - reach); x <= cx + reach; x++) {
      const along = ((x - cx) * Math.cos(angle) + (y - cy) * Math.sin(angle)) / (length / 2);
      const across = Math.abs(-(x - cx) * Math.sin(angle) + (y - cy) * Math.cos(angle));
      if (Math.abs(along) > 1) continue;
      const half = (width / 2) * (1 - Math.abs(along + 0.15) ** 1.8);
      if (across > half) continue;
      canvas.set(x, y, tone(colors, level - (along < -0.55 ? 1.3 : 0) - (across > half - 0.8 ? 0.5 : 0)));
    }
  }
}

/** Copa de hojas en varias cúpulas [x, y, radio]: primero las de fuera; las centrales tapan. */
function drawCanopy(canvas, random, domes, colors, leaf, base, zoom) {
  const middle = canvas.width / 2;
  for (const [cx, cy, radius] of domes) {
    forEachCell(canvas, (x, y) => {
      if (Math.hypot(x - cx, y - cy) < radius - 1 + (smoothNoise(x, y, 6 * zoom, cx) - 0.5) * 4) canvas.set(x, y, colors[0]);
    });
    for (let ring = radius; ring > 0; ring -= leaf * 0.62) {
      const count = Math.max(3, Math.round((TAU * ring) / (leaf * 0.72)));
      const turn = random() * TAU;
      for (let i = 0; i < count; i++) {
        const angle = turn + (i / count) * TAU + (random() - 0.5) * 0.35;
        const [x, y] = [cx + Math.cos(angle) * ring, cy + Math.sin(angle) * ring];
        const level =
          base + lightAt(angle) * (ring / radius) * 1.2 + ((middle - x) * 0.5 + (middle - y) * 0.75) / middle +
          (1 - ring / radius) * 1.1 + (random() - 0.5) * 1.2;
        drawLeaf(canvas, x, y, angle + (random() - 0.5) * 0.5, leaf + random() * 1.6, leaf * 0.62, colors, level);
      }
    }
  }
}

const scale = (domes, zoom) => domes.map((dome) => dome.map((value) => value * zoom));

/** Fruta redonda de cerca, con su brillo y la sombra que echa en las hojas. `colors`, del más oscuro al más claro. */
function drawFruit(canvas, x, y, radius, colors, shadow) {
  const reach = Math.ceil(radius * 1.6);
  for (let oy = -reach; oy <= reach; oy++) {
    for (let ox = -reach; ox <= reach; ox++) {
      const light = -(ox + oy) / radius;
      if (Math.hypot(ox, oy) <= radius) canvas.set(x + ox, y + oy, tone(colors, (colors.length - 1) * (0.5 + light * 0.36)));
      else if (Math.hypot(ox - radius * 0.4, oy - radius * 0.5) <= radius) canvas.set(x + ox, y + oy, shadow);
    }
  }
}

/** Pino: pisos de ramas en estrella, cada uno girado sobre el de debajo y con su sombra. */
function buildPine(zoom) {
  const canvas = createCanvas(72 * zoom, 72 * zoom);
  const random = createRandom(23);
  const [cx, cy] = [35 * zoom, 35 * zoom];
  const tiers = [[34, 19], [28, 16], [21.5, 13], [15, 10], [8.5, 7]].map(([radius, count]) => [radius * zoom, Math.round(count * (1 + (zoom - 1) * 0.35))]);
  tiers.forEach(([radius, count], tier) => {
    const turn = tier * 0.42 + 0.2;
    const branches = Array.from({ length: count }, (_, i) => ({
      angle: turn + (i / count) * TAU + (random() - 0.5) * 0.16,
      length: radius * (0.88 + random() * 0.14),
    }));
    for (const pass of ["shadow", "branch"]) {
      for (const { angle, length } of branches) {
        const drop = pass === "shadow" ? 2 * zoom : 0;
        if (pass === "shadow" && tier === 0) continue;
        // Agujas a los dos lados, más cortas hacia la punta
        for (let along = 1; along <= length; along += 1) {
          const t = along / length;
          const spread = Math.min(along * 0.5, (1 - t) * radius * 0.2 + 1.3);
          for (const side of [-1, 1]) {
            const root = [cx + Math.cos(angle) * along + drop, cy + Math.sin(angle) * along + drop];
            const lean = angle + side * 0.95;
            const tip = [root[0] + Math.cos(lean) * spread, root[1] + Math.sin(lean) * spread];
            const level = 1.5 + tier * 0.34 + lightAt(angle) * 0.95 + t * 1.15 + (side < 0 === lightAt(angle + Math.PI / 2) < 0 ? 0.45 : -0.45);
            const needle = tone(PINE, level + (random() - 0.5) * 0.7);
            drawLine(canvas, root, tip, () => (pass === "shadow" ? (canvas.get(Math.round(tip[0]), Math.round(tip[1])) ? PINE[0] : null) : needle));
          }
        }
      }
    }
  });
  for (const [x, y, level] of [[0, 0, 5], [-1, 0, 5], [0, -1, 5], [1, 0, 4], [0, 1, 3]]) canvas.set(cx + x, cy + y, PINE[level]);
  addOutline(canvas, OUTLINE.pine);
  return canvas;
}

/** Olivo: ramos sueltos de hoja fina y plateada, con el tronco asomando por los huecos y aceitunas. */
function buildOlive(zoom) {
  const canvas = createCanvas(72 * zoom, 72 * zoom);
  const random = createRandom(58);
  const domes = [[22, 17, 12], [46, 15, 12], [59, 31, 11], [55, 51, 12], [35, 58, 11], [15, 48, 11], [11, 31, 10], [26, 33, 14], [44, 31, 13], [36, 45, 13]];
  drawCanopy(canvas, random, scale(domes, zoom), OLIVE, zoom > 1 ? 7 : 5, 2.3, zoom);
  for (const [from, to] of [[[35, 38], [24, 24]], [[36, 38], [51, 26]], [[36, 39], [48, 50]], [[35, 40], [22, 46]]]) {
    for (let side = 0; side < zoom; side++) drawLine(canvas, [from[0] * zoom + side, from[1] * zoom], [to[0] * zoom + side, to[1] * zoom], (t) => (random() < 0.62 ? BARK[t < 0.4 ? 2 : 1] : null));
  }
  // El envés plateado de las hojas que mueve el aire
  for (let i = 0; i < 70 * zoom ** 2; i++) {
    const [x, y] = [8 + Math.floor(random() * 56 * zoom), 8 + Math.floor(random() * 56 * zoom)];
    if (!canvas.get(x - 3, y) || !canvas.get(x + 3, y) || !canvas.get(x, y - 3) || !canvas.get(x, y + 3)) continue;
    const level = x + y < 80 * zoom ? 5 : 4;
    canvas.set(x, y, OLIVE[level]);
    canvas.set(x + (random() < 0.5 ? 1 : -1), y - 1, OLIVE[level]);
  }
  for (let i = 0; i < 30 * zoom; i++) {
    const [x, y] = [9 + Math.floor(random() * 54 * zoom), 9 + Math.floor(random() * 54 * zoom)];
    if (!canvas.get(x - 3, y) || !canvas.get(x + 4, y) || !canvas.get(x, y - 3) || !canvas.get(x, y + 4)) continue;
    if (zoom > 1) drawFruit(canvas, x, y, 1.8, FRUIT, OLIVE[0]);
    else for (const [ox, oy, shade] of [[0, 0, 2], [1, 0, 1], [0, 1, 1], [1, 1, 0]]) canvas.set(x + ox, y + oy, FRUIT[shade]);
  }
  addOutline(canvas, OUTLINE.olive);
  return canvas;
}

/** Naranjo: copa redonda y prieta, con naranjas repartidas. */
function buildOrange(zoom) {
  const canvas = createCanvas(64 * zoom, 64 * zoom);
  const random = createRandom(77);
  const domes = [[19, 16, 13], [43, 16, 13], [50, 36, 12], [40, 49, 12], [20, 47, 12], [12, 31, 11], [31, 31, 17]];
  drawCanopy(canvas, random, scale(domes, zoom), CITRUS, zoom > 1 ? 8.4 : 5.6, 2.6, zoom);
  for (const [x, y] of [[18, 13], [34, 10], [47, 19], [10, 28], [26, 25], [41, 31], [53, 37], [18, 41], [32, 43], [44, 50], [25, 54]]) {
    if (zoom > 1) {
      drawFruit(canvas, x * zoom, y * zoom, 2.4 * zoom, ORANGE, CITRUS[0]);
      drawLeaf(canvas, x * zoom + 2, y * zoom - 2.6 * zoom, -0.5, 8, 4.5, CITRUS, 5);
      continue;
    }
    for (let oy = -2; oy <= 3; oy++) {
      for (let ox = -2; ox <= 3; ox++) {
        if (Math.hypot(ox, oy) <= 2.3) canvas.set(x + ox, y + oy, ORANGE[ox + oy > 1 ? 1 : ox + oy < -1 ? 3 : 2]);
        else if (Math.hypot(ox - 1, oy - 1) <= 2.4) canvas.set(x + ox, y + oy, CITRUS[0]);
      }
    }
    canvas.set(x, y - 3, CITRUS[5]);
    canvas.set(x + 1, y - 3, CITRUS[4]);
  }
  addOutline(canvas, OUTLINE.orange);
  return canvas;
}

for (const [name, build] of Object.entries({ "tree-pine": buildPine, "tree-olive": buildOlive, "tree-orange": buildOrange })) {
  await saveCanvas(build(1), path.join(SCENE_DIR, `${name}.webp`));
  await saveCanvas(build(2), path.join(SCENE_DIR, `${name}-near.webp`));
}
