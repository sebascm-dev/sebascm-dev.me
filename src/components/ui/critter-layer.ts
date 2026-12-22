// Registro de los animales pequeños de la escena. Cada uno avanza por su cuenta y devuelve
// los sprites que hay que pintar; HeroCritters.tsx los dibuja todos en un único lienzo.

export interface CritterSprite {
  /** Hoja con los fotogramas en horizontal */
  src: string
  frames: number
  frame: number
  /** Lado en píxeles de pantalla */
  size: number
  /** Centro, en coordenadas de ventana */
  x: number
  y: number
  /** Grados */
  angle: number
  /** Sombra separada del cuerpo: es lo que da altura en una vista cenital */
  shadow?: { dx: number; dy: number }
  /** En tierra bajo las tarjetas, bajo los nenúfares, a ras de agua o en el aire (por defecto) */
  layer?: CritterDepth
}

export type CritterDepth = 'floor' | 'water' | 'ground' | 'air'

export interface Critter {
  /** Avanza dt segundos. Devuelve null cuando ha terminado */
  step: (dt: number) => CritterSprite[] | null
  /** Se llama una sola vez, al terminar o al retirarlo */
  onDone?: () => void
}

export class CritterLayer {
  private readonly critters = new Set<Critter>()
  private readonly listeners = new Set<() => void>()

  get isEmpty() {
    return this.critters.size === 0
  }

  /** Devuelve la función que retira al animal */
  add(critter: Critter): () => void {
    this.critters.add(critter)
    this.emit()
    return () => this.remove(critter)
  }

  step(dt: number): CritterSprite[] {
    const sprites: CritterSprite[] = []
    for (const critter of [...this.critters]) {
      const drawn = critter.step(dt)
      if (drawn) sprites.push(...drawn)
      else this.remove(critter)
    }
    return sprites
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private remove(critter: Critter) {
    if (!this.critters.delete(critter)) return
    critter.onDone?.()
    this.emit()
  }

  private emit() {
    this.listeners.forEach((listener) => listener())
  }
}

export const heroCritters = new CritterLayer()
