import * as THREE from 'three'
import { AROUND, BESIDE, COVER, type GroveTheme } from '@/lib/project-plot'
import { CHUNK, Props, foliageTexture, rng, shadowTexture, type Shape } from './flight-mesh-kit'
import { HOME_Y, type Shot } from './flight-path'
import { createSupports } from './flight-supports'
import { createTerrain, riverBounds } from './flight-terrain'
import type { createFlightWind } from './flight-wind'
import { addForest, addNeighbour, tuft } from './flight-vegetation'

const flowers = [0xe3c96b, 0xe7dcb1, 0xc485a5]

export function buildValley(scene: THREE.Scene, theme: GroveTheme, shots: Shot[], end: number, narrow: boolean, wind?: ReturnType<typeof createFlightWind>) {
  const terrain = createTerrain(theme, narrow, shots)
  const supports = createSupports(theme)
  const isDry = theme === 'raft' ? (x: number, y: number) => {
    const [left, right] = riverBounds(y, shots)
    return x < left || x > right
  } : undefined
  const shadowMap = shadowTexture()
  const foliageMap = foliageTexture()
  const plant = new THREE.MeshLambertMaterial({ flatShading: true })
  const foliage = new THREE.MeshLambertMaterial({ map: foliageMap, flatShading: true })
  wind?.adorn(plant)
  wind?.adorn(foliage)
  const shade = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false })
  const shapes: Record<Shape, THREE.BufferGeometry> = {
    box: new THREE.BoxGeometry(),
    rock: new THREE.IcosahedronGeometry(0.61),
    leaves: new THREE.IcosahedronGeometry(0.58, narrow ? 0 : 1),
    needles: new THREE.ConeGeometry(0.57, 1, 7, 1),
    trunk: new THREE.CylinderGeometry(0.32, 0.5, 1, 6),
    shadow: new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
  }
  const shared = new Set(Object.values(shapes))
  const stopsByChunk = new Map<number, { shot: Shot; index: number }[]>()
  shots.forEach((shot, index) => {
    const center = Math.round(shot.y / CHUNK) * CHUNK
    const entries = stopsByChunk.get(center) ?? []
    entries.push({ shot, index })
    stopsByChunk.set(center, entries)
  })
  const loaded = new Map<number, THREE.Group>()
  const range = narrow ? 1 : 2
  const last = Math.ceil(end / CHUNK) + 1
  let active: number | undefined
  let aheadTimer = 0

  function build(center: number) {
    if (loaded.has(center)) return
    const group = new THREE.Group()
    const random = rng(9183 + center)
    const props = new Props()
    terrain.build(group, props, center, random)
    addForest(props, center, random, narrow, isDry)
    for (const { shot, index } of stopsByChunk.get(center) ?? []) {
      supports.place(group, props, random, shot.x, shot.y, shot.width, shot.height)
      const around = BESIDE[theme][index % BESIDE[theme].length]
      for (const neighbour of around) {
        if (narrow && neighbour.wideOnly) continue
        const localX = neighbour.x + (neighbour.right ? shot.width : 0) - shot.width / 2
        addNeighbour(props, random, neighbour, shot.x - Math.sign(shot.x) * localX, shot.y - shot.height / 2 + neighbour.y + (neighbour.below ? shot.height : 0))
      }
    }
    if (center === 0) {
      supports.place(group, props, random, 0, HOME_Y, COVER.width, COVER.height, true)
      for (const prop of AROUND[theme]) {
        if (narrow && prop.wideOnly) continue
        addNeighbour(props, random, prop, prop.x - COVER.width / 2, HOME_Y + prop.y - COVER.height / 2)
      }
      for (let i = 0; i < 38; i++) {
        const angle = i * 2.4
        const x = Math.cos(angle) * (121 + random() * 26)
        const y = HOME_Y + Math.sin(angle) * (76 + random() * 24)
        if (Math.abs(x) < 110 && y < HOME_Y + 115 && y > HOME_Y - 84) continue
        if (isDry && !isDry(x, y)) continue
        tuft(props, random, x, y, 13 + random() * 12, i % 4 === 0 ? flowers[i % 3] : undefined)
      }
    }
    props.build(group, shapes, plant, shade, foliage)
    group.traverse((object) => {
      object.updateMatrix()
      object.matrixAutoUpdate = false
      if (object instanceof THREE.InstancedMesh) object.computeBoundingSphere()
    })
    group.updateMatrixWorld(true)
    loaded.set(center, group)
  }

  function unload(center: number, group: THREE.Group) {
    scene.remove(group)
    group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      if (!shared.has(object.geometry)) object.geometry.dispose()
      if (object instanceof THREE.InstancedMesh) object.dispose()
    })
    loaded.delete(center)
  }

  function show(y: number) {
    const tile = Math.max(-1, Math.min(last, Math.round(y / CHUNK)))
    if (active === tile) return
    const direction = tile >= (active ?? tile) ? 1 : -1
    active = tile
    clearTimeout(aheadTimer)
    for (let i = Math.max(-2, tile - range); i <= Math.min(last + 1, tile + range); i++) build(i * CHUNK)
    for (const [center, group] of loaded) {
      const distance = Math.abs(center / CHUNK - tile)
      if (distance <= range) {
        if (!group.parent) scene.add(group)
      } else if (distance > range + 1) {
        unload(center, group)
      } else {
        scene.remove(group)
      }
    }
    // El tramo siguiente se prepara antes de cruzar el límite, con la primera imagen ya pintada.
    aheadTimer = window.setTimeout(() => {
      const next = tile + direction * (range + 1)
      if (next >= -2 && next <= last + 1) build(next * CHUNK)
    }, 140)
  }

  return {
    show,
    dispose() {
      clearTimeout(aheadTimer)
      for (const [center, group] of loaded) unload(center, group)
      shared.forEach((geometry) => geometry.dispose())
      terrain.dispose()
      supports.dispose()
      for (const material of [plant, shade, foliage]) material.dispose()
      for (const texture of [shadowMap, foliageMap]) texture.dispose()
    },
  }
}
