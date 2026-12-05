// Two looks: the site as it is (with the bug and security fixes), and the Hub
// (پیشخوان), which takes any palette × font × light/dark from ./themes.
import { DEFAULT_FONT, DEFAULT_MODE, DEFAULT_PALETTE, FONTS, PALETTES, THEME_STORAGE_KEY } from './themes';

export type LookId = 'original' | 'hub';

export interface LookMeta { id: LookId; name: string; latin: string; }
export const LOOKS: LookMeta[] = [
  { id: 'original', name: 'نسخهٔ فعلی', latin: 'Original' },
  { id: 'hub', name: 'پیشخوان', latin: 'Hub' },
];

export const LOOK_IDS = LOOKS.map(l => l.id);
export const DEFAULT_LOOK: LookId = (LOOK_IDS as string[]).includes(process.env.NEXT_PUBLIC_DEFAULT_LOOK || '')
  ? (process.env.NEXT_PUBLIC_DEFAULT_LOOK as LookId) : 'original';
export const LOOK_STORAGE_KEY = 'amirant_look';
export const DEV_STORAGE_KEY = 'amirant_dev';

export function isLookId(value: unknown): value is LookId {
  return typeof value === 'string' && (LOOK_IDS as string[]).includes(value);
}

// Runs in <head> before React hydrates, so the chosen look, palette, font and
// mode paint first time. URL parameters (?look= &palette= &font= &mode=) win
// and are remembered, so a combination can be shared as a link.
export const LOOK_BOOT_SCRIPT = `(function(){var d=document.documentElement;try{var q=new URLSearchParams(location.search);
var ids=${JSON.stringify(LOOK_IDS)},pals=${JSON.stringify(PALETTES.map(p => p.id))},fonts=${JSON.stringify(FONTS.map(f => f.id))},modes=['light','dark','auto'];
var l=q.get('look');if(ids.indexOf(l)>=0){localStorage.setItem('${LOOK_STORAGE_KEY}',l)}else{l=localStorage.getItem('${LOOK_STORAGE_KEY}')}
var t={};try{t=JSON.parse(localStorage.getItem('${THEME_STORAGE_KEY}')||'{}')||{}}catch(e){}
if(pals.indexOf(q.get('palette'))>=0)t.palette=q.get('palette');if(fonts.indexOf(q.get('font'))>=0)t.font=q.get('font');if(modes.indexOf(q.get('mode'))>=0)t.mode=q.get('mode');
localStorage.setItem('${THEME_STORAGE_KEY}',JSON.stringify(t));
if(q.get('dev')==='1')localStorage.setItem('${DEV_STORAGE_KEY}','1');if(q.get('dev')==='0')localStorage.removeItem('${DEV_STORAGE_KEY}');
var f=ids.indexOf(l)>=0?l:'${DEFAULT_LOOK}';d.dataset.look=f;
d.dataset.palette=pals.indexOf(t.palette)>=0?t.palette:'${DEFAULT_PALETTE}';d.dataset.font=fonts.indexOf(t.font)>=0?t.font:'${DEFAULT_FONT}';
var m=modes.indexOf(t.mode)>=0?t.mode:'${DEFAULT_MODE}';if(m==='auto')m=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';d.dataset.mode=m;
if(f!=='original')d.classList.add('look-pending')}catch(e){d.dataset.look='${DEFAULT_LOOK}'}})();`;
