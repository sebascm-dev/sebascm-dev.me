// Director de escena: decide quién puede llamar la atención y cuándo, para que el Hero
// no se convierta en una feria. Quien quiera hacer algo vistoso pide turno y lo devuelve al acabar.

export const MAX_ACTS = 2

export class SceneDirector {
  private readonly limit: number
  private readonly acts = new Map<string, symbol>()

  constructor(limit = MAX_ACTS) {
    this.limit = limit
  }

  get busy() {
    return this.acts.size
  }

  /** Devuelve la función que libera el turno, o null si la escena está llena o ya lo tiene */
  request(id: string): (() => void) | null {
    if (this.acts.has(id) || this.acts.size >= this.limit) return null
    const turn = Symbol(id)
    this.acts.set(id, turn)
    // Liberar dos veces no debe quitar un turno pedido después
    return () => {
      if (this.acts.get(id) === turn) this.acts.delete(id)
    }
  }
}

export const heroDirector = new SceneDirector()
