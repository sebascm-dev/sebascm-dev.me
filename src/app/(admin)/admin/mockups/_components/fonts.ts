// Fonts of the mockup studio: Inter for the interface and a dozen families for
// the text layers. Loaded only on this route and never preloaded; the browser
// asks for a file the first time some text actually uses it.

import {
  Archivo_Black,
  Bebas_Neue,
  Caveat,
  DM_Serif_Display,
  Instrument_Serif,
  Inter,
  JetBrains_Mono,
  Manrope,
  Outfit,
  Playfair_Display,
  Poppins,
  Sora,
  Space_Grotesk,
} from 'next/font/google'

const inter = Inter({ subsets: ['latin'], variable: '--font-studio', display: 'swap' })
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap', preload: false })
const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-space-grotesk', display: 'swap', preload: false })
const sora = Sora({ subsets: ['latin'], variable: '--font-sora', display: 'swap', preload: false })
const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap', preload: false })
const poppins = Poppins({ subsets: ['latin'], weight: ['400', '700'], style: ['normal', 'italic'], variable: '--font-poppins', display: 'swap', preload: false })
const archivoBlack = Archivo_Black({ subsets: ['latin'], weight: '400', variable: '--font-archivo-black', display: 'swap', preload: false })
const bebas = Bebas_Neue({ subsets: ['latin'], weight: '400', variable: '--font-bebas', display: 'swap', preload: false })
const playfair = Playfair_Display({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-playfair', display: 'swap', preload: false })
const instrumentSerif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-instrument-serif', display: 'swap', preload: false })
const dmSerif = DM_Serif_Display({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-dm-serif', display: 'swap', preload: false })
const caveat = Caveat({ subsets: ['latin'], variable: '--font-caveat', display: 'swap', preload: false })
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains-mono', display: 'swap', preload: false })

export const studioFontVariables = [
  inter, manrope, spaceGrotesk, sora, outfit, poppins, archivoBlack, bebas, playfair, instrumentSerif, dmSerif, caveat, jetbrainsMono,
]
  .map((font) => font.variable)
  .join(' ')
