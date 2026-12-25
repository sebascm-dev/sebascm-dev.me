// Qué sitio de la ribera le toca a cada proyecto. Los tres son cosas que hay de verdad junto a un río, y nunca
// salen dos iguales. Lo que va de cada proyecto se nota en lo que alguien se ha dejado allí. Módulo puro.

/** Losa de piedra al sol, manta de merienda en la hierba y balsa fondeada en una ensenada */
export type GroveTheme = 'slab' | 'blanket' | 'raft'
/** Palas de pádel junto a la manta; piedras en equilibrio sobre la losa */
export type Keepsake = 'rackets' | 'stones'

export interface GroveKind {
  theme: GroveTheme
  keepsake?: Keepsake
}

/** Pistas de la ficha, ya sin tildes, y el sitio en el que mejor encajan */
const HINTS: { theme: GroveTheme; keepsake: Keepsake; words: RegExp }[] = [
  { theme: 'blanket', keepsake: 'rackets', words: /padel|tenis|raqueta/ },
  { theme: 'slab', keepsake: 'stones', words: /fisio|salud|clinic|terap|bienestar|masaj|yoga|\bspa\b/ },
]
const THEMES: GroveTheme[] = ['slab', 'blanket', 'raft']

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Sitio de cada proyecto (llegan del más nuevo al más antiguo, tres como mucho). Al repartir va antes el más antiguo */
export function groveKinds(projects: { title: string; summary?: string }[]): GroveKind[] {
  const hints = projects.map(({ title, summary = '' }) => {
    const text = plain(`${title} ${summary}`)
    return HINTS.find(({ words }) => words.test(text))
  })
  const themes: (GroveTheme | undefined)[] = projects.map(() => undefined)
  const isFree = (theme: GroveTheme) => !themes.includes(theme)
  for (let i = projects.length - 1; i >= 0; i--) {
    const theme = hints[i]?.theme
    if (theme && isFree(theme)) themes[i] = theme
  }
  for (let i = projects.length - 1; i >= 0; i--) themes[i] ??= THEMES.find(isFree)
  return themes.map((theme = 'slab', i) => ({ theme, keepsake: hints[i]?.theme === theme ? hints[i]?.keepsake : undefined }))
}
