// The sounds of the studio. All of them are made by the studio itself, from
// oscillators and noise: here is what they are called and how long they last.

import type { Sound } from './sound'

const effect = <T extends string>(id: T, label: string, duration: number) => ({ id, label, duration })

export const EFFECTS = [
  {
    id: 'whooshes',
    label: 'Barridos',
    sounds: [effect('whoosh', 'Barrido', 700), effect('whoosh-soft', 'Suave', 950), effect('whoosh-fast', 'Rápido', 380), effect('whoosh-deep', 'Grave', 1_100), effect('whoosh-up', 'Hacia arriba', 620), effect('air', 'Aire', 1_300)],
  },
  {
    id: 'clicks',
    label: 'Clics',
    sounds: [effect('click', 'Clic', 90), effect('double-click', 'Doble clic', 260), effect('mouse', 'Ratón', 170), effect('key', 'Tecla', 140), effect('typing', 'Escribir', 1_500), effect('switch', 'Interruptor', 160), effect('shutter', 'Cámara', 340)],
  },
  {
    id: 'pops',
    label: 'Pops',
    sounds: [effect('pop', 'Pop', 150), effect('bubble', 'Burbuja', 190), effect('drop', 'Gota', 340), effect('cork', 'Corcho', 240), effect('bubbles', 'Burbujas', 800)],
  },
  {
    id: 'interface',
    label: 'Interfaz',
    sounds: [effect('notification', 'Aviso', 1_000), effect('message', 'Mensaje', 450), effect('success', 'Éxito', 1_200), effect('error', 'Error', 520), effect('open', 'Abrir', 360), effect('close', 'Cerrar', 360)],
  },
  {
    id: 'accents',
    label: 'Acentos',
    sounds: [effect('impact', 'Impacto', 1_900), effect('riser', 'Tensión', 2_000), effect('shimmer', 'Destello', 1_600), effect('bell', 'Campana', 2_300), effect('glitch', 'Interferencia', 620)],
  },
] as const

export type EffectId = (typeof EFFECTS)[number]['sounds'][number]['id']

/** A piece of `bars` bars of four beats, that can go round as many times as it takes. */
type Piece<T extends string> = { id: T; label: string; mood: string; bpm: number; bars: number; /** Of its cover. */ colors: [string, string, string] }

const piece = <T extends string>(id: T, label: string, mood: string, bpm: number, bars: number, colors: [string, string, string]): Piece<T> => ({ id, label, mood, bpm, bars, colors })

export const MUSIC = [
  piece('horizon', 'Horizonte', 'Luminosa', 112, 16, ['#ffb84d', '#ff6a3d', '#3f7cff']),
  piece('pulse', 'Pulso', 'Tecnológica', 118, 16, ['#1fd6c1', '#1668ff', '#0a1440']),
  piece('drive', 'Impulso', 'House', 124, 16, ['#ff3d71', '#ff8a00', '#5b1bd6']),
  piece('summer', 'Verano', 'Tropical', 105, 16, ['#ffd84d', '#ff5fa2', '#24c6dc']),
  piece('neon', 'Neón', 'Synthwave', 100, 16, ['#ff2fd0', '#6a1bff', '#0b0b3a']),
  piece('stroll', 'Paseo', 'Acústica', 96, 8, ['#c7e86a', '#3fae6b', '#f4c95d']),
  piece('studio', 'Estudio', 'Lo-fi', 82, 8, ['#d9a77a', '#8a5a7d', '#2b2d5b']),
  piece('night', 'Noche', 'Trap suave', 70, 8, ['#5661ff', '#1a1b4b', '#c24bff']),
  piece('orbit', 'Órbita', 'Cinemática', 90, 16, ['#8fb7ff', '#27406e', '#0a0f1f']),
  piece('crystal', 'Cristal', 'Ambiental', 70, 8, ['#c9f5ff', '#7fb8ff', '#b79bff']),
] as const satisfies Piece<string>[]

export type MusicId = (typeof MUSIC)[number]['id']

/** Beats in a bar, and ms in a minute. */
const BEATS = 4
const MINUTE = 60_000

export const pieceLength = ({ bpm, bars }: Pick<Piece<string>, 'bpm' | 'bars'>): number => (bars * BEATS * MINUTE) / bpm

export const effectSound = ({ id, label, duration }: { id: EffectId; label: string; duration: number }): Sound => ({ id, own: false, label, duration })
export const musicSound = (music: (typeof MUSIC)[number]): Sound => ({ id: music.id, own: false, label: music.label, duration: pieceLength(music) })
