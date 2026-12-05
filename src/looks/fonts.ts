// Every face is self-hosted by next/font at build time (no Google request from
// the visitor's browser). Only Vazirmatn is preloaded; the others download only
// when the active look actually renders text in them.
// Each was checked for Persian letters (پ چ ژ گ) and Persian digits (۴ ۵ ۶).
import { Vazirmatn, Estedad, Fustat, Lalezar, IBM_Plex_Sans_Arabic, Mada, Parastoo, Noto_Naskh_Arabic } from 'next/font/google';

const vazirmatn = Vazirmatn({ subsets: ['arabic', 'latin'], variable: '--font-vazirmatn', display: 'swap' });
const estedad = Estedad({ subsets: ['arabic', 'latin'], variable: '--font-estedad', display: 'swap', preload: false });
const fustat = Fustat({ subsets: ['arabic', 'latin'], variable: '--font-fustat', display: 'swap', preload: false });
const lalezar = Lalezar({ subsets: ['arabic', 'latin'], weight: '400', variable: '--font-lalezar', display: 'swap', preload: false });
const plexArabic = IBM_Plex_Sans_Arabic({ subsets: ['arabic', 'latin'], weight: ['300', '400', '500', '600', '700'], variable: '--font-plex-arabic', display: 'swap', preload: false });
const mada = Mada({ subsets: ['arabic', 'latin'], variable: '--font-mada', display: 'swap', preload: false });
const parastoo = Parastoo({ subsets: ['arabic', 'latin'], variable: '--font-parastoo', display: 'swap', preload: false, adjustFontFallback: false });
const naskh = Noto_Naskh_Arabic({ subsets: ['arabic', 'latin'], variable: '--font-naskh', display: 'swap', preload: false });

export const fontVariables = [vazirmatn, estedad, fustat, lalezar, plexArabic, mada, parastoo, naskh].map(f => f.variable).join(' ');
