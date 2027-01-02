import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8')

describe('arquitectura CSS y carga de fuentes entre /admin y portada pública', () => {
  it('admin.css no declara una segunda capa @layer utilities de Tailwind que pise a globals.css tras cerrar sesión', () => {
    const adminCss = read('src/app/(admin)/admin/admin.css')
    expect(adminCss).not.toMatch(/@import\s+["']tailwindcss/)
    expect(adminCss).not.toMatch(/@source\s+/)
    expect(adminCss).toContain('--ds-canvas')
  })

  it('globals.css compila una única capa de Tailwind que incluye también el panel y excluye tests/scripts', () => {
    const globalsCss = read('src/app/globals.css')
    expect(globalsCss).toMatch(/@import\s+["']tailwindcss["']/)
    expect(globalsCss).not.toContain('@source not "./(admin)"')
    expect(globalsCss).not.toContain('@source not "../components/admin"')
    expect(globalsCss).toContain('--color-canvas: var(--ds-canvas)')
  })

  it('Hero usa un breakpoint en rem (87.5rem) para que no quede tapado por xl: (80rem) en Tailwind v4', () => {
    const hero = read('src/components/sections/Hero.tsx')
    expect(hero).not.toContain('min-[1400px]:')
    expect(hero).toContain('min-[87.5rem]:w-[420px]')
  })

  it('las fuentes del estudio de mockups llevan todas preload: false para no precargar Inter en rutas públicas', () => {
    const fonts = read('src/app/(admin)/admin/mockups/_components/fonts.ts')
    expect(fonts).toMatch(/Inter\(\{[^}]*preload:\s*false[^}]*\}\)/)
  })
})
