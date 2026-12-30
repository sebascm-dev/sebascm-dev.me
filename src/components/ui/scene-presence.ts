// Quién anda por la escena ahora mismo, para que unos animales reaccionen a otros sin conocerse.
// Coordenadas de ventana. Lo escriben la capa de patos y la vida del estanque en cada fotograma.

export interface PresencePoint {
  x: number
  y: number
}

export const scenePresence: {
  /** Mamá y crías: asustan a los bichos */
  ducks: PresencePoint[]
  /** Los ciervos de visita: cuerpo y hocico. Peces, rana y gorrión se apartan */
  deer: PresencePoint[]
  /** La mariposa del prado, a la que persiguen las crías */
  butterfly: PresencePoint | null
} = {
  ducks: [],
  deer: [],
  butterfly: null,
}
