// Genera las formas 3D del estudio de mockups (/admin/mockups) y los fondos
// abstractos que se hacen con ellas.
//
//   node scripts/mockup-shapes.mjs                    las 84 formas
//   node scripts/mockup-shapes.mjs glass chrome       solo esos juegos
//   node scripts/mockup-shapes.mjs --backdrops        los fondos abstractos
//   node scripts/mockup-shapes.mjs --backdrops 13 14  solo esos fondos
//   … --from CARPETA                                  convierte un render ya hecho
//
// Blender las modela, ilumina y dibuja (scripts/mockup-shapes/); aquí solo se
// lanza y se pasan a WebP, en grande para el lienzo y en pequeño para las
// miniaturas. Hace falta Blender 5 y una gráfica con OptiX; si no está en su
// carpeta de siempre, su ruta va en la variable BLENDER. Las formas son
// cuadradas y sin recortar, para que al cambiar una pieza por otra ocupen lo
// mismo.

import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const HERE = dirname(fileURLToPath(import.meta.url))
const IMAGES = join(HERE, '..', 'public', 'images', 'mockups')
const BLENDER = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'

/** Qué guion de Blender dibuja cada cosa, cómo se elige una parte y cómo se guarda. */
const SHAPES = {
  script: 'render.py',
  only: '--set',
  out: join(IMAGES, 'formas'),
  file: /^(([a-z]+)-[a-z]+)\.png$/,
  mini: [180, 180],
  webp: { quality: 88, alphaQuality: 100, effort: 6, smartSubsample: true },
}
const BACKDROPS = {
  script: 'backdrops.py',
  only: '--only',
  out: join(IMAGES, 'fondos'),
  file: /^(abstract-(\d+))\.png$/,
  mini: [176, 132],
  webp: { quality: 82, effort: 6, smartSubsample: true },
}

const args = process.argv.slice(2)
const from = args.includes('--from') ? args.splice(args.indexOf('--from'), 2)[1] : null
const kind = args.includes('--backdrops') ? BACKDROPS : SHAPES
const chosen = args.filter((arg) => arg !== '--backdrops')
const folder = from ?? (await mkdtemp(join(tmpdir(), 'formas-')))

if (!from) {
  const only = chosen.length ? [kind.only, chosen.join(',')] : []
  execFileSync(BLENDER, ['-b', '--factory-startup', '-P', join(HERE, 'mockup-shapes', kind.script), '--', '--out', folder, ...only], { stdio: 'inherit' })
}

await mkdir(kind.out, { recursive: true })
const files = (await readdir(folder)).flatMap((file) => {
  const [, name, group] = file.match(kind.file) ?? []
  return name && (!chosen.length || chosen.includes(group)) ? [{ file, name }] : []
})
const sizes = await Promise.all(
  files.map(async ({ file, name }) => {
    const picture = sharp(join(folder, file))
    const { size } = await picture.clone().webp(kind.webp).toFile(join(kind.out, `${name}.webp`))
    await picture.clone().resize(...kind.mini, { kernel: 'lanczos3' }).webp({ ...kind.webp, quality: 86 }).toFile(join(kind.out, `${name}-mini.webp`))
    return size
  }),
)
files.forEach(({ name }, i) => console.log(`${name.padEnd(22)} ${Math.round(sizes[i] / 1024)} KB`))
console.log(`Total: ${Math.round(sizes.reduce((a, b) => a + b, 0) / 1024)} KB`)
if (!from) await rm(folder, { recursive: true })
