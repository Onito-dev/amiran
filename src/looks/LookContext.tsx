'use client';
import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DEFAULT_LOOK, DEV_STORAGE_KEY, LOOK_STORAGE_KEY, isLookId, type LookId } from './registry';
import { DEFAULT_FONT, DEFAULT_MODE, DEFAULT_PALETTE, THEME_STORAGE_KEY, isFont, isModePref, isPalette, type Mode, type ModePref } from './themes';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface Theme { palette: string; font: string; mode: ModePref; }
interface LookState {
  look: LookId; setLook: (id: LookId) => void;
  theme: Theme; setTheme: (patch: Partial<Theme>) => void; resolvedMode: Mode;
  devMode: boolean; setDevMode: (on: boolean) => void;
}
const initialTheme: Theme = { palette: DEFAULT_PALETTE, font: DEFAULT_FONT, mode: DEFAULT_MODE };
const Ctx = createContext<LookState>({ look: DEFAULT_LOOK, setLook: () => {}, theme: initialTheme, setTheme: () => {}, resolvedMode: 'light', devMode: false, setDevMode: () => {} });

export function useLook() { return useContext(Ctx); }

const systemDark = () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
const resolve = (m: ModePref): Mode => m === 'auto' ? (systemDark() ? 'dark' : 'light') : m;

// Shareable address: keep ?look= (and the theme for the Hub) in the URL without a navigation.
function syncUrl(look: LookId, theme: Theme) {
  const url = new URL(window.location.href);
  url.searchParams.set('look', look);
  for (const k of ['palette', 'font', 'mode'] as const) {
    if (look === 'hub') url.searchParams.set(k, theme[k]); else url.searchParams.delete(k);
  }
  window.history.replaceState(window.history.state, '', url);
}

export function LookProvider({ children }: { children: React.ReactNode }) {
  // Start from the defaults on the server; the boot script already painted the
  // right look, and this syncs React state to it before the first paint.
  const [look, setLookState] = useState<LookId>(DEFAULT_LOOK);
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  const [resolvedMode, setResolvedMode] = useState<Mode>('light');
  const [devMode, setDevModeState] = useState(false);
  const devRef = useRef(false);
  devRef.current = devMode;

  useIsoLayoutEffect(() => {
    const d = document.documentElement;
    if (isLookId(d.dataset.look)) setLookState(d.dataset.look);
    let stored: Partial<Theme> = {};
    try { stored = JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) || '{}') || {}; } catch { /* storage off */ }
    setThemeState({
      palette: isPalette(d.dataset.palette) ? d.dataset.palette : DEFAULT_PALETTE,
      font: isFont(d.dataset.font) ? d.dataset.font : DEFAULT_FONT,
      mode: isModePref(stored.mode) ? stored.mode : DEFAULT_MODE,
    });
    setResolvedMode(d.dataset.mode === 'dark' ? 'dark' : 'light');
    d.classList.remove('look-pending');
  }, []);

  useEffect(() => {
    let dev = process.env.NEXT_PUBLIC_DEV_LOOKS === 'true';
    try { dev = dev || localStorage.getItem(DEV_STORAGE_KEY) === '1'; } catch { /* storage off */ }
    setDevModeState(dev);
  }, []);

  // "auto" follows the system setting live.
  useEffect(() => {
    if (theme.mode !== 'auto') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => { const m = mq.matches ? 'dark' : 'light'; document.documentElement.dataset.mode = m; setResolvedMode(m); };
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [theme.mode]);

  const setLook = useCallback((id: LookId) => {
    setLookState(id);
    document.documentElement.dataset.look = id;
    try { localStorage.setItem(LOOK_STORAGE_KEY, id); } catch { /* storage off */ }
    setThemeState(t => { syncUrl(id, t); return t; });
  }, []);

  const setTheme = useCallback((patch: Partial<Theme>) => {
    setThemeState(prev => {
      const next = { ...prev, ...patch };
      const d = document.documentElement;
      const mode = resolve(next.mode);
      // Colours cross-fade instead of snapping when the theme changes.
      d.classList.add('theme-shift');
      window.setTimeout(() => d.classList.remove('theme-shift'), 450);
      d.dataset.palette = next.palette; d.dataset.font = next.font; d.dataset.mode = mode;
      setResolvedMode(mode);
      try { localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(next)); } catch { /* storage off */ }
      // Only the studio (dev mode) writes the combination into the address bar.
      if (devRef.current && isLookId(d.dataset.look)) syncUrl(d.dataset.look, next);
      return next;
    });
  }, []);

  const setDevMode = useCallback((on: boolean) => {
    setDevModeState(on);
    try { if (on) localStorage.setItem(DEV_STORAGE_KEY, '1'); else localStorage.removeItem(DEV_STORAGE_KEY); } catch { /* storage off */ }
  }, []);

  return <Ctx.Provider value={{ look, setLook, theme, setTheme, resolvedMode, devMode, setDevMode }}>{children}</Ctx.Provider>;
}
