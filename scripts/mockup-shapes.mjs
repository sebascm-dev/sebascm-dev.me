// Genera las formas 3D del estudio de mockups (/admin/mockups).
//
//   node scripts/mockup-shapes.mjs                    las 42
//   node scripts/mockup-shapes.mjs glass chrome       solo esos juegos
//   node scripts/mockup-shapes.mjs --from CARPETA     convierte un render ya hecho
//
// Blender las modela, ilumina y dibuja (scripts/mockup-shapes/); aquí solo se
// lanza y se pasan a WebP, en grande para el lienzo y en pequeño para las
// miniaturas. Hace falta Blender 5 y una gráfica con OptiX; si no está en su
// carpeta de siempre, su ruta va en la variable BLENDER. Las imágenes son
// cuadradas y sin recortar, para que al cambiar una pieza por otra ocupen lo
// mismo.

import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = join(HERE, '..', 'public', 'images', 'mockups', 'formas')
const BLENDER = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'
const MINI = 180

const args = process.argv.slice(2)
const from = args.includes('--from') ? args.splice(args.indexOf('--from'), 2)[1] : null
const folder = from ?? (await mkdtemp(join(tmpdir(), 'formas-')))

if (!from) {
  const sets = args.length ? ['--set', args.join(',')] : []
  execFileSync(BLENDER, ['-b', '--factory-startup', '-P', join(HERE, 'mockup-shapes', 'render.py'), '--', '--out', folder, ...sets], { stdio: 'inherit' })
}

await mkdir(OUT, { recursive: true })
let total = 0
for (const file of await readdir(folder)) {
  const name = file.match(/^([a-z]+-[a-z]+)\.png$/)?.[1]
  if (!name || (args.length && !args.includes(name.split('-')[0]))) continue
  const picture = sharp(join(folder, file))
  const { size } = await picture.clone().webp({ quality: 88, alphaQuality: 100, effort: 6, smartSubsample: true }).toFile(join(OUT, `${name}.webp`))
  await picture.clone().resize(MINI, MINI, { kernel: 'lanczos3' }).webp({ quality: 86, alphaQuality: 100, effort: 6, smartSubsample: true }).toFile(join(OUT, `${name}-mini.webp`))
  total += size
  console.log(`${name.padEnd(22)} ${Math.round(size / 1024)} KB`)
}
console.log(`Total: ${Math.round(total / 1024)} KB`)
if (!from) await rm(folder, { recursive: true })
