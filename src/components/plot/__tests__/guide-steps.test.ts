import { describe, expect, it } from 'vitest'
import { heading, turnTowards } from '../guide-steps'

describe('pasos del guía', () => {
  it('mira hacia donde anda', () => {
    expect([heading(0, 1), heading(1, 0), heading(0, -1), heading(-1, 0)]).toEqual([0, 4, 8, 12])
  })
  it('se gira por el lado corto', () => {
    expect([turnTowards(0, 12), turnTowards(15, 2), turnTowards(3, 3)]).toEqual([15, 0, 3])
  })
})
