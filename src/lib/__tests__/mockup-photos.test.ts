import { describe, it, expect } from 'vitest'
import { BACKGROUND_CATEGORIES, PHOTO_THEMES, backgroundSort, colorName, lightnessAndChroma, photoBackdrop, photoColors, photosLike, readPhotos, searchPhotos } from '../mockup'
import index from '../mockup/photos.json'

const photos = readPhotos(index)

describe('index of photos', () => {
  it('has every photo once, with its colours and what it is of', () => {
    expect(photos.length).toBeGreaterThan(500)
    expect(new Set(photos.map((p) => p.id)).size).toBe(photos.length)
    expect(index.themes.every((theme) => theme in PHOTO_THEMES)).toBe(true)
    expect(index.photos.every((row) => String(row[6]).length > 0)).toBe(true)
    expect(photos.every((p) => p.colors.length > 0 && p.author && p.aspect > 0.4 && p.aspect < 3)).toBe(true)
  })

  it('asks for a small picture to choose from, and for no more than the original for the canvas', () => {
    const [big, small] = readPhotos({ themes: ['sea'], photos: [[7, 'abc', 'Ana', 6000, 4000, '112233', 'a'], [8, 'def', 'Luis', 2500, 1667, '112233', 'a']] })
    expect(big.thumb).toBe('https://picsum.photos/id/7/160/107.webp')
    expect(big.full).toBe('https://picsum.photos/id/7/3840/2560.jpg')
    expect(small.full).toBe('https://picsum.photos/id/8/2500/1667.jpg')
    expect(small.link).toBe('https://unsplash.com/photos/def')
  })
})

describe('photos of the catalogue', () => {
  const presets = BACKGROUND_CATEGORIES.find((c) => c.id === 'earth')!.presets.filter((p) => p.photo)
  const addresses = (css: string) => [...css.matchAll(/url\("(.+?)"\)/g)].map(([, url]) => url)

  it('come from the selection, as it describes them', () => {
    expect(presets.length).toBeGreaterThanOrEqual(22)
    for (const { photo, label } of presets) expect(index.photos.find(([id]) => id === photo!.id)?.slice(3, 5), label).toEqual([photo!.width, photo!.height])
  })

  it('leave their colours in place of the photo until it arrives', () => {
    for (const { id, css, thumb } of presets) {
      expect(css).toMatch(/^linear-gradient\((#[0-9a-f]{6}(, )?){3}\)$/)
      expect(thumb!.endsWith(`, ${css}`)).toBe(true)
      expect(backgroundSort(id)).toBe('image')
    }
  })

  it('are asked for with some pixels to spare, a small copy first', () => {
    const photo = { id: 7, width: 6000, height: 4000 }
    expect(photoBackdrop(photo, { width: 132, height: 88 }, 'red')).toBe('url("https://picsum.photos/id/7/160/107.webp") center / cover no-repeat, red')
    expect(addresses(photoBackdrop(photo, { width: 420, height: 236 }, 'red'))).toEqual(['https://picsum.photos/id/7/480/320.webp'])
    expect(addresses(photoBackdrop(photo, { width: 1920, height: 1080 }, 'red'))).toEqual(['https://picsum.photos/id/7/2880/1920.jpg', 'https://picsum.photos/id/7/480/320.webp'])
    // Upright, it is the height that has to be covered.
    expect(addresses(photoBackdrop(photo, { width: 1080, height: 1920 }, 'red'))[0]).toBe('https://picsum.photos/id/7/3840/2560.jpg')
  })

  it('never ask for more than the original has', () => {
    expect(addresses(photoBackdrop({ id: 8, width: 2500, height: 1667 }, { width: 7680, height: 4320 }, 'red'))[0]).toBe('https://picsum.photos/id/8/2500/1667.jpg')
    expect(addresses(photoBackdrop({ id: 7, width: 6000, height: 4000 }, { width: 7680, height: 4320 }, 'red'))[0]).toBe('https://picsum.photos/id/7/3840/2560.jpg')
  })
})

describe('search of photos', () => {
  const ids = (query: string) => searchPhotos(photos, query).map((p) => p.id)

  it('does not mind accents, plurals, capitals or filler words', () => {
    const mountains = ids('montaña')
    expect(mountains.length).toBeGreaterThan(50)
    for (const same of ['montanas', 'MONTAÑAS', 'fotos de montañas', 'mountains']) expect(ids(same)).toEqual(mountains)
  })

  it('wants every word to match', () => {
    const both = ids('mar atardecer')
    expect(both.length).toBeGreaterThan(5)
    expect(both.every((id) => ids('mar').includes(id) && ids('atardecer').includes(id))).toBe(true)
    expect(ids('mar zapatos')).toEqual([])
  })

  it('finds by colour, by light and by author', () => {
    const lightnessOf = (id: string) => photos.find((p) => p.id === id)!.colors[0][0]
    expect(ids('azul').length).toBeGreaterThan(50)
    expect(ids('oscuro mate').length).toBeGreaterThan(20)
    expect(ids('oscuro mate').every((id) => lightnessOf(id) < 0.5)).toBe(true)
    expect(ids('paul jarvis').length).toBeGreaterThan(3)
    expect(ids('blanco y negro')).toEqual(ids('monocromo'))
  })

  it('every suggested subject has something to show', () => {
    for (const subject of ['Abstracto', 'Geométrico', 'Minimal', 'Dunas', 'Oscuro mate', 'Mar', 'Montaña', 'Noche', 'Ciudad']) expect(ids(subject).length, subject).toBeGreaterThan(12)
  })
})

describe('colours of the photos', () => {
  it('names colours as people do', () => {
    const names = { '#ffffff': 'blanco', '#000000': 'negro', '#808080': 'gris', '#ff0000': 'rojo', '#ff8a1f': 'naranja', '#ffb878': 'albaricoque', '#ffe100': 'amarillo', '#1fa83c': 'verde', '#12b5b0': 'turquesa', '#2457ff': 'azul', '#0b1a4a': 'azul marino', '#8b3dff': 'morado', '#ff3dbb': 'fucsia', '#6b3a1a': 'marrón' }
    for (const [hex, name] of Object.entries(names)) expect(colorName(hex), hex).toBe(name)
  })

  it('puts first the photos that share the colour, and before if it covers more of them', () => {
    const three = readPhotos({
      themes: ['sea'],
      photos: [
        [1, 'a', 'Ana', 3000, 2000, '1b4fd6ffffff', 'a'],
        [2, 'b', 'Ana', 3000, 2000, '1b4fd6ffffffe8791c', 'a'],
        [3, 'c', 'Ana', 3000, 2000, 'e07420ffffff', 'a'],
      ],
    })
    expect(photosLike(three, ['#e8791c']).map((p) => p.id)).toEqual(['3', '2', '1'])
    expect(photosLike(three, []).map((p) => p.id)).toEqual(['1', '2', '3'])
  })

  it('goes by the brand of a screenshot, or by its surface when it has none', () => {
    const colors = photoColors(['#ffffff', '#ff5a36', '#1b1b2b', '#2f6bff'])
    expect(colors).toContain('#ff5a36')
    expect(colors.every((hex) => lightnessAndChroma(hex).chroma > 0.1)).toBe(true)
    expect(photoColors(['#101010', '#fafafa'])).toEqual(['#101010'])
    expect(photoColors([])).toEqual([])
  })
})
