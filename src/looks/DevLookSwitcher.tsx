'use client';
import React, { useEffect, useState } from 'react';
import { useLook } from './LookContext';
import { LOOKS } from './registry';
import { FONTS, PALETTES, type ModePref } from './themes';

const MODES: { id: ModePref; label: string }[] = [{ id: 'light', label: 'روشن' }, { id: 'dark', label: 'تیره' }, { id: 'auto', label: 'خودکار' }];

// Theme studio. Shown when NEXT_PUBLIC_DEV_LOOKS=true, after visiting any page
// with ?dev=1, or after pressing Ctrl+Alt+D. Pick the look, then combine any
// palette with any font, in light or dark, and copy a link to the result.
export default function DevLookSwitcher() {
  const { look, setLook, theme, setTheme, resolvedMode, devMode, setDevMode } = useLook();
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState('');
  const pIndex = Math.max(0, PALETTES.findIndex(p => p.id === theme.palette));
  const fIndex = Math.max(0, FONTS.findIndex(f => f.id === theme.font));
  const palette = PALETTES[pIndex];
  const font = FONTS[fIndex];

  useEffect(() => { try { setOpen(localStorage.getItem('amirant_studio_open') !== '0'); } catch { /* */ } }, []);
  const toggleOpen = () => setOpen(o => { try { localStorage.setItem('amirant_studio_open', o ? '0' : '1'); } catch { /* */ } return !o; });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey && event.altKey && event.key.toLowerCase() === 'd') { event.preventDefault(); setDevMode(!devMode); return; }
      if (!devMode || !event.altKey) return;
      if ((event.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const k = event.key.toLowerCase();
      if (k === 'p' || k === ']') { event.preventDefault(); setTheme({ palette: PALETTES[(pIndex + 1) % PALETTES.length].id }); }
      if (k === '[') { event.preventDefault(); setTheme({ palette: PALETTES[(pIndex - 1 + PALETTES.length) % PALETTES.length].id }); }
      if (k === 'f') { event.preventDefault(); setTheme({ font: FONTS[(fIndex + 1) % FONTS.length].id }); }
      if (k === 'm') { event.preventDefault(); setTheme({ mode: resolvedMode === 'dark' ? 'light' : 'dark' }); }
      if (k === 'l') { event.preventDefault(); toggleOpen(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [devMode, pIndex, fIndex, resolvedMode, setDevMode, setTheme]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!devMode) return null;

  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 1800); } catch { window.prompt('کپی کنید:', text); }
  };
  const shareLink = () => {
    const url = new URL(window.location.origin + '/');
    url.searchParams.set('look', look);
    if (look === 'hub') { url.searchParams.set('palette', theme.palette); url.searchParams.set('font', theme.font); url.searchParams.set('mode', theme.mode); }
    return url.toString();
  };
  const shuffle = () => {
    const pick = <T,>(a: T[], not: T) => { const rest = a.filter(x => x !== not); return rest[Math.floor(Math.random() * rest.length)]; };
    setTheme({ palette: pick(PALETTES, palette).id, font: pick(FONTS, font).id });
  };

  return <aside className="studio" dir="rtl" aria-label="استودیوی ظاهر" data-open={open}>
    <button type="button" className="studio-bar" onClick={toggleOpen} aria-expanded={open}>
      <span className="studio-chip" aria-hidden="true" style={{ background: palette[resolvedMode].accent }} />
      <b>{look === 'hub' ? `${palette.name} · ${font.name}` : 'نسخهٔ فعلی'}</b>
      <small>{open ? 'بستن' : 'استودیوی ظاهر'}</small>
    </button>
    {open && <div className="studio-body">
      <div className="studio-row">
        <span className="studio-label">طرح</span>
        <div className="studio-seg" role="radiogroup" aria-label="طرح">
          {LOOKS.map(l => <button key={l.id} type="button" role="radio" aria-checked={look === l.id} onClick={() => setLook(l.id)}>{l.name}</button>)}
        </div>
      </div>

      {look === 'hub' ? <>
        <div className="studio-row">
          <span className="studio-label">حالت</span>
          <div className="studio-seg" role="radiogroup" aria-label="حالت روشن یا تیره">
            {MODES.map(m => <button key={m.id} type="button" role="radio" aria-checked={theme.mode === m.id} onClick={() => setTheme({ mode: m.id })}>{m.label}</button>)}
          </div>
        </div>

        <p className="studio-label">رنگ‌بندی</p>
        <div className="studio-palettes" role="radiogroup" aria-label="رنگ‌بندی">
          {PALETTES.map(p => { const t = p[resolvedMode]; return <button key={p.id} type="button" role="radio" aria-checked={p.id === theme.palette} onClick={() => setTheme({ palette: p.id })} title={p.latin}>
            <span className="studio-mini" style={{ background: t.ground }} aria-hidden="true">
              <i style={{ background: t.band }} />
              <span>{t.tones.slice(0, 3).map(c => <em key={c} style={{ background: c }} />)}</span>
              <u style={{ background: t.accent }} />
            </span>
            <span>{p.name}</span>
          </button>; })}
        </div>

        <p className="studio-label">فونت</p>
        <div className="studio-fonts" role="radiogroup" aria-label="فونت">
          {FONTS.map(f => <button key={f.id} type="button" role="radio" aria-checked={f.id === theme.font} onClick={() => setTheme({ font: f.id })}>
            <span className="studio-sample" style={{ fontFamily: f.display, fontWeight: f.headWeight }}>پیشخوان امیرانت ۱۴۰۵</span>
            <small><span style={{ fontFamily: f.text }}>{f.name}</span> · {f.note}</small>
          </button>)}
        </div>

        <div className="studio-actions">
          <button type="button" onClick={shuffle}>ترکیب تصادفی</button>
          <button type="button" onClick={() => copy(shareLink(), 'link')}>{copied === 'link' ? 'کپی شد ✓' : 'کپی لینک این ترکیب'}</button>
        </div>
        <button type="button" className="studio-env" dir="ltr" onClick={() => copy(`NEXT_PUBLIC_DEFAULT_LOOK=hub\nNEXT_PUBLIC_DEFAULT_THEME=${theme.palette},${theme.font},${theme.mode}`, 'env')} title="برای پیش‌فرض کردن این ترکیب در سایت">
          {copied === 'env' ? 'copied ✓' : `NEXT_PUBLIC_DEFAULT_THEME=${theme.palette},${theme.font},${theme.mode}`}
        </button>
      </> : <p className="studio-note">طرح فعلی سایت با رفع اشکال‌ها و اصلاحات امنیتی. برای دیدن رنگ‌بندی‌ها و فونت‌ها «پیشخوان» را انتخاب کنید.</p>}

      <p className="studio-keys" dir="ltr">Alt+P palette · Alt+F font · Alt+M dark · Alt+L fold · Ctrl+Alt+D hide</p>
    </div>}
  </aside>;
}
