/**
 * Genera las hojas de sprites de la familia de patos y de la tortuga, a partir de los mismos modelos
 * voxel que usa la portada de escritorio (así el móvil no descarga three.js):
 *
 *   duck-sheet.webp      16 rumbos × 9 posturas, celdas de 56 px
 *   duckling-sheet.webp  16 rumbos × 9 posturas, celdas de 42 px
 *   turtle.webp          10 posturas en fila, celdas de 30 px: la que señala un proyecto en obras
 *
 * Patos, por columnas: rumbo, de 0 (mira hacia abajo) en pasos de 22,5° hacia la derecha.
 * Por filas: nadar ×2 · andar ×4 · echado · dormido · aleteo. Si cambian, hay que cambiar
 * src/components/ui/journey-family.ts.
 * Tortuga: quieta · coge aire · mira a un lado · al otro · parpadea · busca · muerde · mastica ·
 * se esconde · asoma. Las encadena `journey-turtle` en src/app/globals.css.
 *
 * Uso: node scripts/assets/make-duck-sprites.mjs [duck] [duckling] [turtle]   (sin nombres, todas)
 * Necesita el CLI `agent-browser`.
 */
import { exec } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "vite";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCENE_DIR = path.join(ROOT, "public/images/scene");

const PAGE = `
import * as THREE from '/node_modules/three/build/three.module.js'
import { applyDuckPose, createVoxelDuck, createVoxelDuckling } from '/src/components/ui/duck-model.ts'
import { applyTurtlePose, createVoxelTurtle, TURTLE_EYE_LEVEL } from '/src/components/ui/turtle-model.ts'
import { createVoxelScene } from '/src/components/ui/voxel-scene.ts'

const HEADINGS = 16
const base = { x: 0, y: 0, headYaw: 0, headPitch: 0, bodyPitch: 0, bodyRoll: 0, bobY: 0, lift: 0,
  waterBlend: 0, inWater: false, beakOpen: 0, wingFlap: 0, tailWag: 0, footStepL: 0, footStepR: 0, shadowScale: 1, state: 'idle' }
const swim = { ...base, waterBlend: 1, inWater: true }
const POSES = [
  { ...swim, bobY: 0.012, headPitch: -0.05, tailWag: 0.35 },
  { ...swim, bobY: -0.012, headPitch: 0.12, tailWag: -0.35 },
  { ...base, footStepL: 1, footStepR: -1, bodyRoll: 0.07 },
  { ...base, bobY: 0.03 },
  { ...base, footStepL: -1, footStepR: 1, bodyRoll: -0.07 },
  { ...base, bobY: 0.03, headPitch: 0.08 },
  { ...base, sit: 1 },
  { ...base, sit: 1, sleep: 1 },
  { ...swim, wingSpread: 1, beakOpen: 1, headPitch: -0.2 },
]

// De lado y algo vuelta hacia quien mira, para que se le vea la cara
const calm = { x: 0, y: 0, heading: -0.95, phase: 0, strideL: 0, strideR: 0, tuck: 0, neck: 1, headYaw: 0, headPitch: 0,
  lids: 0, jaw: 0, isEating: false, sprawl: 0, breath: 0, tail: 0, wobble: 0 }
const TURTLE_POSES = [
  calm,
  { ...calm, neck: 1.12, breath: 1, tail: 0.5 },
  { ...calm, neck: 1.1, headYaw: 0.75 },
  { ...calm, neck: 1.1, headYaw: -0.75 },
  { ...calm, lids: 1 },
  { ...calm, neck: 1.2, headPitch: 0.7, headYaw: 0.3 },
  { ...calm, neck: 0.85, headPitch: 0.3, isEating: true, jaw: 1 },
  { ...calm, neck: 1, isEating: true },
  { ...calm, tuck: 1, neck: 0 },
  { ...calm, tuck: 1, neck: 0.62 },
]

/** Lienzo de trabajo con la cámara y las luces de la portada */
function stage(size, half, eyeLevel) {
  const canvas = document.createElement('canvas')
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(size, size, false)
  renderer.setClearColor(0x000000, 0)
  return { canvas, renderer, ...createVoxelScene(THREE, half, eyeLevel) }
}

function turtleSheet(size, half) {
  const { canvas, renderer, scene, camera } = stage(size, half, TURTLE_EYE_LEVEL)
  const rig = createVoxelTurtle(THREE)
  scene.add(rig.root)
  const out = document.createElement('canvas')
  out.width = size * TURTLE_POSES.length
  out.height = size
  TURTLE_POSES.forEach((pose, i) => {
    applyTurtlePose(rig, pose)
    renderer.render(scene, camera)
    out.getContext('2d').drawImage(canvas, i * size, 0)
  })
  return out.toDataURL('image/png')
}

function sheet(create, size, half, scale) {
  const { canvas, renderer, scene, camera } = stage(size, half, 0.24)
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const rig = create(THREE, plane)
  const group = new THREE.Group()
  group.scale.setScalar(scale)
  group.add(rig.root)
  scene.add(group)

  const out = document.createElement('canvas')
  out.width = size * HEADINGS
  out.height = size * POSES.length
  const ctx = out.getContext('2d')
  POSES.forEach((pose, row) => {
    for (let col = 0; col < HEADINGS; col++) {
      renderer.localClippingEnabled = pose.waterBlend > 0
      applyDuckPose(rig, { ...pose, heading: (col / HEADINGS) * Math.PI * 2 })
      renderer.render(scene, camera)
      ctx.drawImage(canvas, col * size, row * size)
    }
  })
  return out.toDataURL('image/png')
}

window.sheets = {
  duck: sheet(createVoxelDuck, 56, 1.38, 1),
  duckling: sheet(createVoxelDuckling, 42, 1.035, 0.75),
  turtle: turtleSheet(30, (30 / 56) * 1.38),
}
`;

/** Cada hoja y su archivo */
const FILES = { duck: "duck-sheet.webp", duckling: "duckling-sheet.webp", turtle: "turtle.webp" };
const asked = process.argv.slice(2);
const names = asked.length ? asked : Object.keys(FILES);
for (const name of names) if (!FILES[name]) throw new Error(`No hay hoja «${name}»: ${Object.keys(FILES).join(", ")}`);

const plugin = {
  name: "duck-sheet",
  resolveId: (id) => (id === "/duck-sheet.js" ? id : null),
  load: (id) => (id === "/duck-sheet.js" ? PAGE : null),
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url !== "/") return next();
      res.setHeader("Content-Type", "text/html");
      res.end('<!doctype html><script type="module" src="/duck-sheet.js"></script>');
    });
  },
};

const server = await createServer({ root: ROOT, configFile: false, logLevel: "error", plugins: [plugin], server: { port: 5199 } });
await server.listen();
// Asíncrono: una llamada síncrona pararía el servidor que sirve la página
const run = promisify(exec);
const browser = async (command) =>
  (await run(`agent-browser --session sprites ${command}`, { maxBuffer: 64e6, timeout: 30_000 })).stdout;
const temp = mkdtempSync(path.join(os.tmpdir(), "patos-"));
try {
  await browser("open http://localhost:5199/");
  await browser("wait --fn window.sheets");
  for (const name of names) {
    const reply = await browser(`eval window.sheets.${name}`);
    const data = reply.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
    if (!data) throw new Error(`Sin imagen de ${name}: ${reply.slice(0, 200)}`);
    const file = path.join(temp, `${name}.webp`);
    await sharp(Buffer.from(data[1], "base64")).webp({ lossless: true, effort: 6 }).toFile(file);
    copyFileSync(file, path.join(SCENE_DIR, FILES[name]));
    console.log(FILES[name]);
  }
} finally {
  await browser("close").catch(() => {});
  await server.close();
  rmSync(temp, { recursive: true, force: true });
}
