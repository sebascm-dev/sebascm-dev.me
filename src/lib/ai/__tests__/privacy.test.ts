import { describe, expect, it } from 'vitest'
import { findLeaks, isSensitivePath, mapText, redact } from '../privacy'

describe('lo que no sale del repositorio', () => {
  it.each(['.env.local', 'apps/web/.env', 'certs/server.pem', 'data/clientes.csv', 'supabase/seed.sql', 'backups/enero.json', 'docs/auditoria-seguridad.md', 'service-account.json'])('no lee %s', (path) => {
    expect(isSensitivePath(path)).toBe(true)
  })
  it.each(['src/app/page.tsx', 'README.md', 'src/lib/environment.ts', 'docs/reservas.md', 'package.json', 'src/components/KeyboardHint.tsx'])('sí lee %s', (path) => {
    expect(isSensitivePath(path)).toBe(false)
  })

  it.each([
    ['escribe a ana.lopez@clinica.es', 'escribe a [correo]'],
    ['llama al 612 345 678', 'llama al [teléfono]'],
    ['o al +34 959 12 34 56', 'o al [teléfono]'],
    ['tel: 612345678.', 'tel: [teléfono].'],
    ['DNI 12345678Z', 'DNI [documento]'],
    ['ES91 2100 0418 4502 0005 1332', '[cuenta]'],
    ['postgres://user:pass@host/db', '[conexión]'],
    ['const apiKey = "abcdef123456"', 'const apiKey = "[clave]"'],
    ['sk-proj-abcdefghijklmnop1234', '[clave]'],
    ['conecta con 88.12.4.200', 'conecta con [ip]'],
  ])('tapa «%s»', (text, safe) => expect(redact(text)).toBe(safe))

  it('no toca lo que solo se parece', () => {
    const code = 'const id = "a1b2c3"; width: 612; #612345; v16.0.1; localhost 127.0.0.1; x-600000000-y; 2026-12-26; password: ""'
    expect(redact(code)).toBe(code)
  })
})

describe('lo que hay que mirar antes de publicar', () => {
  it('avisa de datos, seguridad, administración y rutas internas, una vez cada cosa', () => {
    const leaks = findLeaks('El panel de administración está en /admin/citas. Escribe a a@b.es o a@b.es. Queda una vulnerabilidad.')
    expect(leaks.map(({ quote }) => quote)).toEqual(['a@b.es', 'vulnerabilidad', 'panel de administración', '/admin/citas'])
  })
  it('un texto normal no da avisos', () => {
    expect(findLeaks('Los pacientes reservan desde el móvil. La agenda se actualiza sola y/o llega un email. https://web.es/apicultura')).toEqual([])
  })
  it('cambia los textos por dentro que estén', () => {
    expect(mapText({ a: ['x', { b: 'x', c: null, d: 2 }] }, () => 'y')).toEqual({ a: ['y', { b: 'y', c: null, d: 2 }] })
  })
})
