// Puente para que otra capa (la familia del móvil) haga ondas en el agua del estanque.

type AddRipple = (u: number, v: number, strength: number) => void

let current: AddRipple | null = null

export function registerPondRipples(add: AddRipple): () => void {
  current = add
  return () => {
    if (current === add) current = null
  }
}

export const pondRipple: AddRipple = (u, v, strength) => current?.(u, v, strength)
