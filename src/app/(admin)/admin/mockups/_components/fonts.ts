// Fonts of the mockup studio: Inter for the interface and thirty-odd families
// for the text layers. Loaded only on this route and never preloaded; the
// browser asks for a file the first time some text actually uses it.

import {
  Anton,
  Archivo_Black,
  Bebas_Neue,
  Bricolage_Grotesque,
  Caveat,
  Chango,
  Cinzel,
  Cutive,
  DM_Sans,
  DM_Serif_Display,
  Fraunces,
  Fredoka,
  Geist,
  Instrument_Serif,
  Inter,
  JetBrains_Mono,
  Jost,
  Kalam,
  Kaushan_Script,
  Libre_Caslon_Display,
  Manrope,
  Michroma,
  Nunito,
  Outfit,
  Permanent_Marker,
  Playfair_Display,
  Poppins,
  Russo_One,
  Shrikhand,
  Sora,
  Space_Grotesk,
  Syne,
  Unbounded,
  Yellowtail,
} from 'next/font/google'

const inter = Inter({ subsets: ['latin'], variable: '--font-studio', display: 'swap', preload: false })
const geist = Geist({ subsets: ['latin'], variable: '--font-geist-text', display: 'swap', preload: false })
const dmSans = DM_Sans({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-dm-sans', display: 'swap', preload: false })
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap', preload: false })
const jost = Jost({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-jost', display: 'swap', preload: false })
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-bricolage', display: 'swap', preload: false })
const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-space-grotesk', display: 'swap', preload: false })
const sora = Sora({ subsets: ['latin'], variable: '--font-sora', display: 'swap', preload: false })
const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap', preload: false })
const poppins = Poppins({ subsets: ['latin'], weight: ['300', '400', '500', '700'], style: ['normal', 'italic'], variable: '--font-poppins', display: 'swap', preload: false })
const nunito = Nunito({ subsets: ['latin'], variable: '--font-nunito', display: 'swap', preload: false })
const fredoka = Fredoka({ subsets: ['latin'], variable: '--font-fredoka', display: 'swap', preload: false })
const instrumentSerif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-instrument-serif', display: 'swap', preload: false })
const playfair = Playfair_Display({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-playfair', display: 'swap', preload: false })
const fraunces = Fraunces({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-fraunces', display: 'swap', preload: false })
const dmSerif = DM_Serif_Display({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-dm-serif', display: 'swap', preload: false })
const libreCaslon = Libre_Caslon_Display({ subsets: ['latin'], weight: '400', variable: '--font-libre-caslon', display: 'swap', preload: false })
const cinzel = Cinzel({ subsets: ['latin'], variable: '--font-cinzel', display: 'swap', preload: false })
const cutive = Cutive({ subsets: ['latin'], weight: '400', variable: '--font-cutive', display: 'swap', preload: false })
const archivoBlack = Archivo_Black({ subsets: ['latin'], weight: '400', variable: '--font-archivo-black', display: 'swap', preload: false })
const anton = Anton({ subsets: ['latin'], weight: '400', variable: '--font-anton', display: 'swap', preload: false })
const bebas = Bebas_Neue({ subsets: ['latin'], weight: '400', variable: '--font-bebas', display: 'swap', preload: false })
const syne = Syne({ subsets: ['latin'], variable: '--font-syne', display: 'swap', preload: false })
const unbounded = Unbounded({ subsets: ['latin'], variable: '--font-unbounded', display: 'swap', preload: false })
const russoOne = Russo_One({ subsets: ['latin'], weight: '400', variable: '--font-russo-one', display: 'swap', preload: false })
const michroma = Michroma({ subsets: ['latin'], weight: '400', variable: '--font-michroma', display: 'swap', preload: false })
const chango = Chango({ subsets: ['latin'], weight: '400', variable: '--font-chango', display: 'swap', preload: false })
const shrikhand = Shrikhand({ subsets: ['latin'], weight: '400', variable: '--font-shrikhand', display: 'swap', preload: false })
const caveat = Caveat({ subsets: ['latin'], variable: '--font-caveat', display: 'swap', preload: false })
const kalam = Kalam({ subsets: ['latin'], weight: ['300', '400', '700'], variable: '--font-kalam', display: 'swap', preload: false })
const permanentMarker = Permanent_Marker({ subsets: ['latin'], weight: '400', variable: '--font-permanent-marker', display: 'swap', preload: false })
const kaushan = Kaushan_Script({ subsets: ['latin'], weight: '400', variable: '--font-kaushan', display: 'swap', preload: false })
const yellowtail = Yellowtail({ subsets: ['latin'], weight: '400', variable: '--font-yellowtail', display: 'swap', preload: false })
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-jetbrains-mono', display: 'swap', preload: false })

export const studioFontVariables = [
  inter, geist, dmSans, manrope, jost, bricolage, spaceGrotesk, sora, outfit, poppins, nunito, fredoka,
  instrumentSerif, playfair, fraunces, dmSerif, libreCaslon, cinzel, cutive,
  archivoBlack, anton, bebas, syne, unbounded, russoOne, michroma, chango, shrikhand,
  caveat, kalam, permanentMarker, kaushan, yellowtail, jetbrainsMono,
]
  .map((font) => font.variable)
  .join(' ')
