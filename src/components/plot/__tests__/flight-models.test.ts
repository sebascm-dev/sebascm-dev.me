import * as THREE from 'three'
import { expect, it } from 'vitest'
import type { GroveTheme } from '@/lib/project-plot'
import { buildValley } from '../flight-models'
import { HOME_Y, planFlight, STEP } from '../flight-path'

it.each<GroveTheme>(['slab', 'blanket', 'raft'])('carga y libera los tramos del paisaje %s al avanzar y volver', (theme) => {
  const { shots } = planFlight([
    { kind: 'home', shapes: [], hasWords: true, side: 'right' },
    { kind: 'shots', shapes: ['wide', 'tall'], hasWords: true, side: 'left' },
  ])
  const scene = new THREE.Scene()
  const valley = buildValley(scene, theme, shots, 20 * STEP, true)

  try {
    valley.show(HOME_Y)
    const opening = [...scene.children]
    expect(opening).toHaveLength(3)
    expect(opening.every((chunk) => chunk.children.some((mesh) => mesh instanceof THREE.InstancedMesh))).toBe(true)

    valley.show(18 * STEP)
    expect(scene.children).toHaveLength(3)
    expect(scene.children.some((chunk) => opening.includes(chunk))).toBe(false)

    valley.show(HOME_Y)
    expect(scene.children).toHaveLength(3)
    expect(scene.children.some((chunk) => opening.includes(chunk))).toBe(false)
  } finally {
    valley.dispose()
  }

  expect(scene.children).toHaveLength(0)
})
