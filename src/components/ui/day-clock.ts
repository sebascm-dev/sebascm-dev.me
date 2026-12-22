// La hora de la escena y cuánto de noche es. Módulo puro.

const DUSK = { from: 19.5, to: 21 }
const DAWN = { from: 7, to: 8.5 }

const blend = (hour: number, { from, to }: { from: number; to: number }) =>
  Math.min(1, Math.max(0, (hour - from) / (to - from)))

/** 0 = día, 1 = noche cerrada, con amanecer y atardecer graduales */
export function nightAt(hour: number): number {
  return hour < 12 ? 1 - blend(hour, DAWN) : blend(hour, DUSK)
}

/** La hora de quien visita, con decimales. `?hora=23` la fuerza para probar */
export function sceneHour(search: string, now = new Date()): number {
  const forced = new URLSearchParams(search).get('hora')
  const value = forced ? Number(forced) : Number.NaN
  if (value >= 0 && value < 24) return value
  return now.getHours() + now.getMinutes() / 60
}

/** A partir de aquí la familia se va a dormir */
export const BEDTIME = 0.9

export const isBedtime = (search: string, now?: Date) => nightAt(sceneHour(search, now)) >= BEDTIME
