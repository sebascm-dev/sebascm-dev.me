import { describe, expect, it } from 'vitest'
import { buildWhatsAppUrl } from '../contact'

describe('buildWhatsAppUrl', () => {
  it('normaliza teléfonos internacionales con espacios y prefijo +', () => {
    expect(buildWhatsAppUrl('+34 612 345 678')).toBe('https://wa.me/34612345678')
    expect(buildWhatsAppUrl('0034-612-345-678')).toBe('https://wa.me/34612345678')
  })

  it('añade prefijo 34 a números españoles de 9 dígitos', () => {
    expect(buildWhatsAppUrl('612 345 678')).toBe('https://wa.me/34612345678')
  })

  it('codifica el mensaje inicial cuando se indica', () => {
    expect(buildWhatsAppUrl('+34612345678', 'Hola, tengo un proyecto')).toBe(
      'https://wa.me/34612345678?text=Hola%2C%20tengo%20un%20proyecto'
    )
  })

  it('devuelve null si falta el teléfono o es inválido', () => {
    expect(buildWhatsAppUrl(null)).toBeNull()
    expect(buildWhatsAppUrl('')).toBeNull()
    expect(buildWhatsAppUrl('12345')).toBeNull()
  })
})
