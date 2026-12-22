// Puente entre el nido (pintado en la escena) y los vuelos: dónde está y si la cigüeña está en casa.

export interface NestPerch {
  /** Coordenadas de ventana */
  x: number
  y: number
}

export class StorkNest {
  private perch: NestPerch | null = null
  private home = true
  private readonly listeners = new Set<() => void>()

  /** null si no hay nido a la vista (pantallas pequeñas) */
  setPerch(perch: NestPerch | null) {
    this.perch = perch
  }

  get position() {
    return this.perch
  }

  get atHome() {
    return this.home
  }

  setHome(home: boolean) {
    if (home === this.home) return
    this.home = home
    this.listeners.forEach((listener) => listener())
  }

  // Propiedad flecha: useSyncExternalStore la llama suelta
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}

export const storkNest = new StorkNest()
