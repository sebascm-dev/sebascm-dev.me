/**
 * Genera las hojas de sprites de la familia de patos para el móvil, a partir del mismo modelo voxel
 * que usa la portada de escritorio (así el móvil no descarga three.js):
 *
 *   duck-sheet.webp      16 rumbos × 9 posturas, celdas de 56 px
 *   duckling-sheet.webp  16 rumbos × 9 posturas, celdas de 42 px
 *
 * Columnas: rumbo, de 0 (mira hacia abajo) en pasos de 22,5° hacia la derecha.
 * Filas: nadar ×2 · andar ×4 · echado · dormido · aleteo. Si cambian, hay que cambiar
 * src/components/ui/journey-family.ts.
 *
 * Uso: node scripts/assets/make-duck-sprites.mjs   (necesita el CLI `agent-browser`)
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

function sheet(create, size, half, scale) {
  const canvas = document.createElement('canvas')
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(size, size, false)
  renderer.setClearColor(0x000000, 0)
  const scene = new THREE.Scene()
  // Misma cámara y mismas luces que HeroDuckLayer
  const tilt = (74 * Math.PI) / 180
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 40)
  camera.position.set(0, 0.24 + 14 * Math.sin(tilt), 14 * Math.cos(tilt))
  camera.lookAt(0, 0.24, 0)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b8da6, 1.55))
  const key = new THREE.DirectionalLight(0xffffff, 1.45)
  key.position.set(-4, 12, 5)
  const rim = new THREE.DirectionalLight(0x7dd3fc, 0.45)
  rim.position.set(6, 4, -6)
  scene.add(key, rim)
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
}
`;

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
  for (const name of ["duck", "duckling"]) {
    const reply = await browser(`eval window.sheets.${name}`);
    const data = reply.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
    if (!data) throw new Error(`Sin imagen de ${name}: ${reply.slice(0, 200)}`);
    const file = path.join(temp, `${name}.webp`);
    await sharp(Buffer.from(data[1], "base64")).webp({ lossless: true, effort: 6 }).toFile(file);
    copyFileSync(file, path.join(SCENE_DIR, `${name}-sheet.webp`));
    console.log(`${name}-sheet.webp`);
  }
} finally {
  await browser("close").catch(() => {});
  await server.close();
  rmSync(temp, { recursive: true, force: true });
}
