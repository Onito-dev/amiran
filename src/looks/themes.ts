// Hub theme system: any palette × any font × light / dark.
// One source of truth: the studio panel reads these lists, and themeCss()
// turns them into the CSS that layout.tsx inlines in <head> (no flash).

export type Mode = 'light' | 'dark';
export type ModePref = Mode | 'auto';

interface Tokens {
  ground: string; surface: string; ink: string; muted: string; line: string; soft: string;
  accent: string; accent2: string; onAccent: string;
  band: string; bandInk: string; hot: string; onHot: string;
  tones: [string, string, string, string, string]; onTone: string;
  footBg: string; footInk: string;
}
export interface Palette { id: string; name: string; latin: string; radius: number; light: Tokens; dark: Tokens; }
export interface FontChoice { id: string; name: string; latin: string; display: string; text: string; headWeight: number; note: string; }

export const PALETTES: Palette[] = [
  {
    id: 'teal', name: 'فیروزه‌ای', latin: 'Turquoise', radius: 18,
    light: { ground: '#eef3f2', surface: '#ffffff', ink: '#11201e', muted: '#566664', line: '#dbe4e2', soft: '#dcefeb',
      accent: '#0d6b62', accent2: '#09524b', onAccent: '#ffffff', band: 'linear-gradient(160deg, #0f6d64, #0a4f48)', bandInk: '#ffffff', hot: '#ff8a3d', onHot: '#2a1404',
      tones: ['#0e8a7d', '#e8772e', '#6a4cd8', '#2a7de1', '#d6457a'], onTone: '#ffffff', footBg: '#0a4842', footInk: '#e6f2f0' },
    dark: { ground: '#0a1211', surface: '#111c1b', ink: '#e4eeec', muted: '#91a4a1', line: '#20302e', soft: '#123029',
      accent: '#3cc4b2', accent2: '#62d6c6', onAccent: '#03201c', band: 'linear-gradient(160deg, #10302c, #0b1d1b)', bandInk: '#e4eeec', hot: '#ff9a52', onHot: '#2a1404',
      tones: ['#3cc4b2', '#ff9a52', '#a28fff', '#6aa8ff', '#ff7aa8'], onTone: '#0a1211', footBg: '#070d0c', footInk: '#cfdcda' },
  },
  {
    id: 'purple', name: 'بنفش امیرانت', latin: 'Amiran purple', radius: 18,
    light: { ground: '#f6f3f8', surface: '#ffffff', ink: '#1e1424', muted: '#685870', line: '#e8dfee', soft: '#f1e3f6',
      accent: '#8e24aa', accent2: '#6a1b9a', onAccent: '#ffffff', band: 'linear-gradient(150deg, #8e24aa, #5b1683)', bandInk: '#ffffff', hot: '#ffc24b', onHot: '#2b1a00',
      tones: ['#8e24aa', '#dd8600', '#10958a', '#d6406f', '#3478d6'], onTone: '#ffffff', footBg: '#2a0f36', footInk: '#f1e6f5' },
    dark: { ground: '#110c15', surface: '#1b1421', ink: '#f0e8f4', muted: '#ab9bb5', line: '#2f2538', soft: '#351b42',
      accent: '#d58cf0', accent2: '#e3a8f6', onAccent: '#25062f', band: 'linear-gradient(150deg, #3a1a4a, #1d1226)', bandInk: '#f0e8f4', hot: '#ffcf66', onHot: '#2b1a00',
      tones: ['#d58cf0', '#ffb547', '#43d1c2', '#ff7fa5', '#72adff'], onTone: '#110c15', footBg: '#0b080e', footInk: '#ddd0e4' },
  },
  {
    id: 'indigo', name: 'نیلی', latin: 'Indigo', radius: 16,
    light: { ground: '#f1f1f8', surface: '#ffffff', ink: '#17163a', muted: '#5d5b83', line: '#e1e0f0', soft: '#e7e6fb',
      accent: '#3a33b8', accent2: '#2a2490', onAccent: '#ffffff', band: '#2e2a8c', bandInk: '#ffffff', hot: '#f5b700', onHot: '#231a00',
      tones: ['#4b44d6', '#dd9008', '#0f9c8a', '#d4467e', '#2f86d9'], onTone: '#ffffff', footBg: '#1b1860', footInk: '#ecebff' },
    dark: { ground: '#0c0c19', surface: '#151528', ink: '#e9e8f7', muted: '#a09fc0', line: '#26264a', soft: '#232056',
      accent: '#8f88ff', accent2: '#aaa4ff', onAccent: '#0d0b2e', band: '#17163e', bandInk: '#e9e8f7', hot: '#ffc933', onHot: '#231a00',
      tones: ['#8f88ff', '#ffb83d', '#3fd1bc', '#ff7fae', '#6cb2ff'], onTone: '#0c0c19', footBg: '#08080f', footInk: '#d6d5ec' },
  },
  {
    id: 'ocean', name: 'آبی اقیانوسی', latin: 'Ocean', radius: 14,
    light: { ground: '#f0f4f9', surface: '#ffffff', ink: '#0f1b2d', muted: '#536276', line: '#dce4ee', soft: '#e0ebfa',
      accent: '#1b5fd1', accent2: '#144aa6', onAccent: '#ffffff', band: 'linear-gradient(165deg, #1a5ad0, #103f97)', bandInk: '#ffffff', hot: '#ffb020', onHot: '#2a1a00',
      tones: ['#1b5fd1', '#ec8420', '#12a07e', '#c8458a', '#7a55d4'], onTone: '#ffffff', footBg: '#0c2350', footInk: '#e3ecfa' },
    dark: { ground: '#090e16', surface: '#111925', ink: '#e6edf7', muted: '#95a3b6', line: '#222e3e', soft: '#13284a',
      accent: '#6aa5ff', accent2: '#8ab8ff', onAccent: '#04142e', band: 'linear-gradient(165deg, #142a4e, #0c1626)', bandInk: '#e6edf7', hot: '#ffbe45', onHot: '#2a1a00',
      tones: ['#6aa5ff', '#ffa552', '#3fd3a8', '#ff86c0', '#a88cff'], onTone: '#090e16', footBg: '#060a10', footInk: '#cdd8e8' },
  },
  {
    id: 'coral', name: 'مرجانی', latin: 'Coral', radius: 22,
    light: { ground: '#f8f1ea', surface: '#fffdfa', ink: '#2b1712', muted: '#735950', line: '#eadbd0', soft: '#fbe3da',
      accent: '#c8401f', accent2: '#a63218', onAccent: '#ffffff', band: '#d9482b', bandInk: '#ffffff', hot: '#ffd166', onHot: '#2b1a00',
      tones: ['#d9482b', '#1d6f6a', '#c08410', '#7a4fc0', '#2f7fc4'], onTone: '#ffffff', footBg: '#2b1712', footInk: '#f8eae2' },
    dark: { ground: '#140f0d', surface: '#1f1714', ink: '#f5e9e3', muted: '#b39a90', line: '#352a25', soft: '#3a1d14',
      accent: '#ff7a59', accent2: '#ff9475', onAccent: '#2a0d05', band: '#2a1913', bandInk: '#f5e9e3', hot: '#ffd166', onHot: '#2b1a00',
      tones: ['#ff7a59', '#4fd1c5', '#f2b544', '#b08cff', '#6cb0ff'], onTone: '#140f0d', footBg: '#0c0908', footInk: '#e4d4cc' },
  },
  {
    id: 'olive', name: 'زیتونی', latin: 'Olive', radius: 10,
    light: { ground: '#f2efe5', surface: '#fffef9', ink: '#1f2416', muted: '#62664d', line: '#e2ddcc', soft: '#ece8d2',
      accent: '#4a5a30', accent2: '#36431f', onAccent: '#fbf8ec', band: '#3c4a2a', bandInk: '#fbf8ec', hot: '#e0a100', onHot: '#211800',
      tones: ['#5b7a2e', '#c08400', '#a2482f', '#2f6f80', '#7a5aa6'], onTone: '#ffffff', footBg: '#2c3720', footInk: '#f2efe5' },
    dark: { ground: '#10120c', surface: '#191c13', ink: '#edeadb', muted: '#a5a68e', line: '#2c3022', soft: '#2a3318',
      accent: '#b5cc6a', accent2: '#c7dc80', onAccent: '#161b08', band: '#1d2314', bandInk: '#edeadb', hot: '#f0b429', onHot: '#211800',
      tones: ['#b5cc6a', '#f0b429', '#e57f62', '#5fb7cc', '#b39ae0'], onTone: '#10120c', footBg: '#090a07', footInk: '#d8d6c6' },
  },
  {
    id: 'graphite', name: 'گرافیتی', latin: 'Graphite', radius: 14,
    light: { ground: '#f2f3f1', surface: '#ffffff', ink: '#151815', muted: '#5c625c', line: '#e0e3df', soft: '#ecf6d6',
      accent: '#1c1f1c', accent2: '#000000', onAccent: '#d9ff6a', band: '#161916', bandInk: '#f2f3f1', hot: '#c5f04a', onHot: '#141a04',
      tones: ['#4d7c0f', '#0e7490', '#b45309', '#7c3aed', '#be185d'], onTone: '#ffffff', footBg: '#0f110f', footInk: '#e6e8e5' },
    dark: { ground: '#0e1013', surface: '#171a1f', ink: '#ecedef', muted: '#9a9fa8', line: '#262a31', soft: '#1f2a12',
      accent: '#c5f04a', accent2: '#d6f77a', onAccent: '#11160a', band: '#14171c', bandInk: '#ecedef', hot: '#c5f04a', onHot: '#11160a',
      tones: ['#c5f04a', '#5fd4c4', '#ffb454', '#9d8cff', '#ff7a9c'], onTone: '#0e1013', footBg: '#08090b', footInk: '#d4d6da' },
  },
];

export const FONTS: FontChoice[] = [
  { id: 'vazir', name: 'وزیرمتن', latin: 'Vazirmatn', display: 'var(--font-vazirmatn)', text: 'var(--font-vazirmatn)', headWeight: 800, note: 'خوانا و آشنا' },
  { id: 'estedad', name: 'استعداد', latin: 'Estedad', display: 'var(--font-estedad)', text: 'var(--font-estedad)', headWeight: 800, note: 'گرد و امروزی' },
  { id: 'plex', name: 'پلکس', latin: 'IBM Plex Arabic', display: 'var(--font-plex-arabic)', text: 'var(--font-plex-arabic)', headWeight: 700, note: 'فنی و مرتب' },
  { id: 'fustat', name: 'فسطاط + وزیرمتن', latin: 'Fustat / Vazirmatn', display: 'var(--font-fustat)', text: 'var(--font-vazirmatn)', headWeight: 800, note: 'تیتر پرشخصیت' },
  { id: 'mada', name: 'مدا + وزیرمتن', latin: 'Mada / Vazirmatn', display: 'var(--font-mada)', text: 'var(--font-vazirmatn)', headWeight: 800, note: 'فشرده و جدی' },
  { id: 'naskh', name: 'نسخ + استعداد', latin: 'Noto Naskh / Estedad', display: 'var(--font-naskh)', text: 'var(--font-estedad)', headWeight: 700, note: 'رسمی و کلاسیک' },
  { id: 'parastoo', name: 'پرستو + وزیرمتن', latin: 'Parastoo / Vazirmatn', display: 'var(--font-parastoo)', text: 'var(--font-vazirmatn)', headWeight: 700, note: 'ظریف و ادبی' },
  { id: 'lalezar', name: 'لاله‌زار + وزیرمتن', latin: 'Lalezar / Vazirmatn', display: 'var(--font-lalezar)', text: 'var(--font-vazirmatn)', headWeight: 400, note: 'پرانرژی و جسور' },
];

// The combination a visitor sees first. Set it per deployment with
// NEXT_PUBLIC_DEFAULT_THEME="teal,vazir,light" (palette, font, light|dark|auto).
const envTheme = (process.env.NEXT_PUBLIC_DEFAULT_THEME || '').split(',').map(s => s.trim());
export const DEFAULT_PALETTE = PALETTES.some(p => p.id === envTheme[0]) ? envTheme[0] : 'teal';
export const DEFAULT_FONT = FONTS.some(f => f.id === envTheme[1]) ? envTheme[1] : 'vazir';
export const DEFAULT_MODE: ModePref = (['light', 'dark', 'auto'] as const).find(m => m === envTheme[2]) || 'light';
export const THEME_STORAGE_KEY = 'amirant_theme';

const vars = (t: Tokens) => [
  `--lk-ground:${t.ground}`, `--lk-surface:${t.surface}`, `--lk-ink:${t.ink}`, `--lk-muted:${t.muted}`, `--lk-line:${t.line}`, `--lk-soft:${t.soft}`,
  `--lk-accent:${t.accent}`, `--lk-accent-2:${t.accent2}`, `--lk-on-accent:${t.onAccent}`,
  `--hb-band:${t.band}`, `--hb-band-ink:${t.bandInk}`, `--hb-hot:${t.hot}`, `--hb-on-hot:${t.onHot}`,
  ...t.tones.map((c, i) => `--hb-t${i}:${c}`), `--hb-on-t:${t.onTone}`,
  `--lk-foot-bg:${t.footBg}`, `--lk-foot-ink:${t.footInk}`,
].join(';');

// Tailwind colours used by the inner pages, re-tinted for dark mode.
const HUES = ['emerald', 'green', 'rose', 'red', 'amber', 'yellow', 'orange', 'blue', 'sky', 'indigo', 'violet', 'teal', 'cyan', 'pink'];
const STEPS: [string, number][] = [['50', 4], ['100', 7], ['200', 13], ['300', 22], ['400', 45], ['500', 58], ['600', 70], ['700', 80], ['800', 90], ['900', 96], ['950', 100]];

export function themeCss() {
  const h = 'html[data-look="hub"]';
  let css = '';
  for (const p of PALETTES) {
    css += `${h}[data-palette="${p.id}"]{${vars(p.light)};--lk-r:${p.radius}px}`;
    css += `${h}[data-palette="${p.id}"][data-mode="dark"]{${vars(p.dark)}}`;
  }
  for (const f of FONTS) css += `${h}[data-font="${f.id}"]{--lk-display:${f.display};--lk-text:${f.text};--lk-h1-w:${f.headWeight};--lk-h2-w:${Math.min(f.headWeight, 750)}}`;
  const neutral = STEPS.map(([s, pct]) => `--color-slate-${s}:color-mix(in srgb,var(--lk-ink) ${pct}%,var(--lk-surface));--color-gray-${s}:color-mix(in srgb,var(--lk-ink) ${pct}%,var(--lk-surface))`).join(';');
  const hues = HUES.map(c => [
    `--color-${c}-50:color-mix(in srgb,var(--hb-${c}) 12%,var(--lk-surface))`, `--color-${c}-100:color-mix(in srgb,var(--hb-${c}) 18%,var(--lk-surface))`,
    `--color-${c}-200:color-mix(in srgb,var(--hb-${c}) 32%,var(--lk-surface))`,
    `--color-${c}-700:color-mix(in srgb,var(--hb-${c}) 70%,var(--lk-ink))`, `--color-${c}-800:color-mix(in srgb,var(--hb-${c}) 55%,var(--lk-ink))`, `--color-${c}-900:color-mix(in srgb,var(--hb-${c}) 40%,var(--lk-ink))`,
  ].join(';')).join(';');
  // --hb-<hue> keeps a mid tone of each hue so the mixes above never refer to themselves.
  const mids: Record<string, string> = { emerald: '#10b981', green: '#22c55e', rose: '#f43f5e', red: '#ef4444', amber: '#f59e0b', yellow: '#eab308', orange: '#f97316', blue: '#3b82f6', sky: '#0ea5e9', indigo: '#6366f1', violet: '#8b5cf6', teal: '#14b8a6', cyan: '#06b6d4', pink: '#ec4899' };
  css += `${h}[data-mode="dark"]{color-scheme:dark;--color-white:var(--lk-surface);--color-black:var(--lk-ink);${neutral};${HUES.map(c => `--hb-${c}:${mids[c]}`).join(';')};${hues}}`;
  css += `${h}[data-mode="dark"] :is(input,select,textarea){background-color:color-mix(in srgb,var(--lk-ink) 5%,var(--lk-surface));color:var(--lk-ink);border-color:var(--lk-line)}`;
  css += `${h}[data-mode="dark"] img[src$="logo.svg"]{filter:invert(1) hue-rotate(180deg)}`;
  return css;
}

export const isPalette = (v: unknown): v is string => typeof v === 'string' && PALETTES.some(p => p.id === v);
export const isFont = (v: unknown): v is string => typeof v === 'string' && FONTS.some(f => f.id === v);
export const isModePref = (v: unknown): v is ModePref => v === 'light' || v === 'dark' || v === 'auto';
