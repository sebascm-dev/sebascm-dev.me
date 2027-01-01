// La cámara y las luces de todos los animales voxel: como están en el mismo prado, se ven con la misma
// inclinación y el mismo sol. Cada uno pone el tamaño de su lienzo.

import type { DuckThree } from './duck-three'

/** Vista casi cenital: coincide con la inclinación del estanque */
const CAMERA_ELEVATION = (74 * Math.PI) / 180
const CAMERA_DISTANCE = 14

/** `halfView` es la mitad del lienzo en unidades del modelo y `eyeLevel`, la altura a la que mira la cámara */
export function createVoxelScene(three: DuckThree, halfView: number, eyeLevel: number) {
  const scene = new three.Scene()
  const camera = new three.OrthographicCamera(-halfView, halfView, halfView, -halfView, 0.1, 40)
  camera.position.set(0, eyeLevel + CAMERA_DISTANCE * Math.sin(CAMERA_ELEVATION), CAMERA_DISTANCE * Math.cos(CAMERA_ELEVATION))
  camera.lookAt(0, eyeLevel, 0)

  // Calibradas para el blanco luminoso de la pata sin perder el relieve en alas y flancos
  scene.add(new three.HemisphereLight(0xffffff, 0x6b8da6, 1.55))
  const key = new three.DirectionalLight(0xffffff, 1.45)
  key.position.set(-4, 12, 5)
  const rim = new three.DirectionalLight(0x7dd3fc, 0.45)
  rim.position.set(6, 4, -6)
  scene.add(key, rim)
  return { scene, camera }
}
