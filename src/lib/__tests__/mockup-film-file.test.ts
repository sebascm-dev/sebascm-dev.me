import { describe, it, expect } from 'vitest'
import { DEFAULT_FILM_CHOICE, FILM_FORMATS, exportFileName, filmSize, findFilmFormat, leftName, reviveFilmChoice, sideName, sizeName } from '../mockup'

describe('filmSize', () => {
  it('takes the shortest side to the size that was asked for', () => {
    expect(filmSize({ width: 1920, height: 1440 }, 1080)).toEqual({ width: 1440, height: 1080 })
    expect(filmSize({ width: 1920, height: 1080 }, 2160)).toEqual({ width: 3840, height: 2160 })
    expect(filmSize({ width: 1080, height: 1920 }, 720)).toEqual({ width: 720, height: 1280 })
  })

  it('always gives even sides, for colours are kept two by two', () => {
    for (const [width, height] of [[1080, 1350], [1290, 2796], [1500, 500], [1179, 2556], [851, 315]]) {
      for (const { sides } of FILM_FORMATS) {
        for (const side of sides) {
          const size = filmSize({ width, height }, side)
          expect([size.width % 2, size.height % 2]).toEqual([0, 0])
        }
      }
    }
  })

  it('does not go past what players can cope with, and keeps the shape', () => {
    const { width, height } = filmSize({ width: 1500, height: 500 }, 2160)
    expect(width).toBe(4096)
    expect(width / height).toBeCloseTo(3, 1)
  })
})

describe('reviveFilmChoice', () => {
  it('starts with an MP4 in 1080p', () => {
    expect(reviveFilmChoice(null)).toEqual(DEFAULT_FILM_CHOICE)
    expect(reviveFilmChoice(null).fine.mp4).toEqual({ side: 1080, rate: 60 })
  })

  it('keeps what was chosen for each kind of file', () => {
    const choice = { format: 'gif', bare: true, fine: { mp4: { side: 2160, rate: 90 }, webm: { side: 720, rate: 30 }, gif: { side: 360, rate: 15 } } }
    expect(reviveFilmChoice(JSON.parse(JSON.stringify(choice)))).toEqual(choice)
  })

  it('leaves out what there is not', () => {
    const { format, bare, fine } = reviveFilmChoice({ format: 'avi', bare: 'yes', fine: { mp4: { side: 999, rate: 60 }, gif: null } })
    expect(format).toBe('mp4')
    expect(bare).toBe(false)
    expect(fine.mp4).toEqual({ side: 1080, rate: 60 })
    expect(fine.gif).toEqual(findFilmFormat('gif').rest)
  })
})

describe('names', () => {
  it('knows sizes by what they are called', () => {
    expect([360, 720, 1080, 1440, 2160].map(sideName)).toEqual(['360p', '720p', '1080p', '2K', '4K'])
  })

  it('tells what a file takes up', () => {
    expect([200, 79_400, 999_400, 1_000_000, 8_440_000, 26_025_250, 412_300_000].map(sizeName)).toEqual(['1 KB', '79 KB', '999 KB', '1 MB', '8,4 MB', '26 MB', '412 MB'])
  })

  it('tells roughly how long there is left', () => {
    expect([900, 11_000, 55_000, 58_000, 170_000].map(leftName)).toEqual(['Quedan unos segundos', 'Quedan unos 15 s', 'Quedan unos 55 s', 'Queda más o menos 1 min', 'Quedan unos 3 min'])
  })

  it('gives films the name of the moment in which they are made', () => {
    expect(exportFileName(new Date(2026, 11, 24, 21, 5, 9), 'webm')).toBe('mockup-2026-12-24-210509.webm')
  })
})
