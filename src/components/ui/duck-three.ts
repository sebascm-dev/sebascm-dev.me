// Subconjunto mínimo de Three.js usado por el pato 3D del Hero.
// Importar por nombre permite tree-shaking real en lugar de bajar el namespace entero (~740 KB).

import {
  BoxGeometry,
  CircleGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OrthographicCamera,
  Plane,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'

export const DUCK_THREE = {
  BoxGeometry,
  CircleGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OrthographicCamera,
  Plane,
  Scene,
  Vector3,
  WebGLRenderer,
}

export type DuckThree = Pick<
  typeof import('three'),
  | 'BoxGeometry'
  | 'CircleGeometry'
  | 'DirectionalLight'
  | 'Group'
  | 'HemisphereLight'
  | 'Mesh'
  | 'MeshBasicMaterial'
  | 'MeshLambertMaterial'
  | 'OrthographicCamera'
  | 'Plane'
  | 'Scene'
  | 'Vector3'
  | 'WebGLRenderer'
>
