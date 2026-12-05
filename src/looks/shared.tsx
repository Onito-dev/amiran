'use client';
import React, { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import type { Service, ServiceRequest, User } from '../types';

export interface LookHomeProps {
  services: Service[];      // active services only
  categories: string[];     // without "همه"
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onSearch: (term: string) => void;
  onExplore: () => void;
  tracking: ReactNode;      // the working tracking form (shared logic)
  faqs: string[][];
  steps: { title: string; text: string }[];
  user: User | null;        // signed-in user, for the look's own header
  onOpenAuth: () => void;   // opens the shared sign-in dialog (OTP)
  requests: ServiceRequest[]; // the signed-in customer's own cases
}

export const fa = (n: number) => new Intl.NumberFormat('fa-IR').format(n);
export const toman = (n: number) => `${fa(n)} تومان`;
export const SUPPORT_TEL = '02188990011';
export const SUPPORT_LABEL = '۰۲۱–۸۸۹۹۰۰۱۱';

// Persian fuzzy-ish match: normalise Arabic/Persian letter variants and ZWNJ.
export function norm(text: string) {
  return text.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[‌ً-ٟ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}
export function searchServices(services: Service[], query: string) {
  const q = norm(query);
  if (!q) return services;
  const words = q.split(' ');
  return services
    .map(s => {
      const hay = norm(`${s.title} ${s.category} ${s.description} ${(s.requiredDocuments || []).join(' ')}`);
      const title = norm(s.title);
      const score = words.reduce((sum, w) => sum + (title.includes(w) ? 3 : hay.includes(w) ? 1 : -10), 0);
      return { s, score };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(x => x.s);
}

// ---- Tehran time, office hours, business days (Persian calendar) ----
// Government offices: Saturday–Wednesday working days; Thursday and Friday off.
// Support desk hours (assumed, confirm before launch): Sat–Wed 8–17, Thu 8–13.
const tehranParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tehran', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(date);
  const get = (t: string) => parts.find(p => p.type === t)?.value || '';
  return { weekday: get('weekday'), hour: Number(get('hour')), minute: Number(get('minute')) };
};
export function tehranClock(date = new Date()) {
  return new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit' }).format(date);
}
export function jalaliLong(date: Date) {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', weekday: 'long', day: 'numeric', month: 'long' }).format(date);
}
export function supportStatus(date = new Date()): { open: boolean; text: string } {
  const { weekday, hour, minute } = tehranParts(date);
  const t = hour + minute / 60;
  const closeAt = weekday === 'Thu' ? 13 : weekday === 'Fri' ? 0 : 17;
  if (closeAt && t >= 8 && t < closeAt) return { open: true, text: `پشتیبانی هم‌اکنون پاسخ می‌دهد؛ تا ساعت ${fa(closeAt)}` };
  const nextDay = weekday === 'Wed' && t >= 17 ? 'پنجشنبه' : weekday === 'Thu' && t >= 13 ? 'شنبه' : weekday === 'Fri' ? 'شنبه' : t < 8 ? 'امروز' : 'فردا';
  return { open: false, text: `پشتیبانی بسته است؛ ${nextDay} ساعت ۸ باز می‌شود` };
}
const isWorkday = (date: Date) => { const wd = tehranParts(date).weekday; return wd !== 'Thu' && wd !== 'Fri'; };
export function addBusinessDays(start: Date, days: number) {
  const d = new Date(start);
  let left = Math.max(1, days);
  let skipped = 0;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    if (isWorkday(d)) left--; else skipped++;
  }
  return { date: d, skipped };
}

// Ticking clock for live bits; updates every 30 s.
export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const id = setInterval(() => setNow(new Date()), intervalMs); return () => clearInterval(id); }, [intervalMs]);
  return now;
}

// Number that counts to its new value (transform-free, text only).
export function CountUp({ value, format = fa }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now(); const a = from.current; const b = value; let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 520); const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(a + (b - a) * eased));
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{format(shown)}</>;
}

export function useLocalList(key: string) {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => { try { setList(JSON.parse(localStorage.getItem(key) || '[]')); } catch { /* ignore */ } }, [key]);
  const save = (next: string[]) => { setList(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ } };
  return [list, save] as const;
}

export function CatalogState({ loading, error, onRetry, empty }: { loading: boolean; error: boolean; onRetry: () => void; empty: boolean }) {
  if (loading) return <p className="look-state" role="status">در حال دریافت فهرست خدمات…</p>;
  if (error) return <p className="look-state" role="status">فهرست خدمات در دسترس نیست. <button type="button" className="look-link" onClick={onRetry}>تلاش دوباره</button></p>;
  if (empty) return <p className="look-state" role="status">هنوز خدمتی ثبت نشده است.</p>;
  return null;
}

export function FaqList({ faqs, className = '' }: { faqs: string[][]; className?: string }) {
  return <div className={`look-faq ${className}`}>{faqs.map(([q, a], i) => <details key={q} open={i === 0} data-reveal><summary>{q}</summary><p>{a}</p></details>)}</div>;
}

// ---------- Jalali helpers ----------
const jp = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { timeZone: 'Asia/Tehran', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' });
export function jalaliParts(date: Date) {
  const parts = jp.formatToParts(date);
  const get = (t: string) => parts.find(p => p.type === t)?.value || '';
  return { year: Number(get('year')), month: Number(get('month')), day: Number(get('day')), weekday: get('weekday') };
}
export const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
export function jalaliShort(date: Date) { const p = jalaliParts(date); return `${fa(p.day)} ${JALALI_MONTHS[p.month - 1]}`; }
export function workdayCount(days: number) { return Math.max(1, days); }

// ---------- the look's own header (home page only) ----------
export function LookNav({ user, onOpenAuth, extra, brandNote }: { user: User | null; onOpenAuth: () => void; extra?: ReactNode; brandNote?: string }) {
  const [open, setOpen] = useState(false);
  const accountPath = user && user.role !== 'customer' ? '/admin' : '/dashboard';
  return <header className="lk-nav">
    <Link href="/" className="lk-brand" aria-label="امیرانت، صفحهٔ اصلی"><b>امیرانت</b>{brandNote && <small>{brandNote}</small>}</Link>
    <nav className="lk-links" aria-label="ناوبری اصلی" data-open={open}>
      <Link href="/services">همهٔ خدمات</Link>
      <Link href="/tracking">پیگیری درخواست</Link>
      <a href="#steps" onClick={() => setOpen(false)}>روند کار</a>
      <a href="#faq" onClick={() => setOpen(false)}>پرسش‌ها</a>
      <a href={`tel:${SUPPORT_TEL}`} className="lk-tel" dir="ltr">{SUPPORT_LABEL}</a>
    </nav>
    {extra}
    {user ? <Link href={accountPath} className="lk-account">{user.firstName ? `کارتابل ${user.firstName}` : 'کارتابل من'}</Link>
      : <button type="button" className="lk-account" onClick={onOpenAuth}>ورود / ثبت‌نام</button>}
    <button type="button" className="lk-menu" aria-expanded={open} aria-label={open ? 'بستن منو' : 'باز کردن منو'} onClick={() => setOpen(o => !o)}><i /><i /></button>
  </header>;
}

export function LookFooter({ note }: { note?: string }) {
  return <footer className="lk-footer">
    <div className="lk-footer-brand"><b>امیرانت</b><p>{note || 'پیشخوان آنلاین کارهای اداری، ثبتی و مالیاتی.'}</p></div>
    <nav aria-label="پیوندهای پایانی"><Link href="/services">همهٔ خدمات</Link><Link href="/tracking">پیگیری درخواست</Link><Link href="/dashboard">کارتابل من</Link><a href="/terms.html">قوانین و مقررات</a><a href="/privacy.html">حریم خصوصی</a></nav>
    <a className="lk-footer-tel" href={`tel:${SUPPORT_TEL}`}><small>پشتیبانی</small><span dir="ltr">{SUPPORT_LABEL}</span></a>
  </footer>;
}

// ---------- custom pop-over picker (listbox) ----------
export function Picker<T extends { id: string }>({ items, value, onChange, label, render, renderOption, className = '' }: {
  items: T[]; value: T | undefined; onChange: (item: T) => void; label: string;
  render: (item: T) => ReactNode; renderOption?: (item: T) => ReactNode; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLSpanElement>(null);
  const listId = React.useId();
  const typed = useRef({ text: '', at: 0 });
  useEffect(() => {
    if (!open) return;
    setActive(Math.max(0, items.findIndex(i => i.id === value?.id)));
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open, items, value]);
  useEffect(() => { if (open) root.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [open, active]);
  const choose = (i: number) => { if (items[i]) { onChange(items[i]); setOpen(false); root.current?.querySelector('button')?.focus(); } };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); setOpen(true); return; }
    if (!open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(items.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(items.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
    else if (e.key === 'Escape' || e.key === 'Tab') { setOpen(false); }
    else if (e.key.length === 1) {
      const now = Date.now(); typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + e.key, at: now };
      const hit = items.findIndex(i => norm(String((i as unknown as { title?: string }).title || '')).startsWith(norm(typed.current.text)));
      if (hit >= 0) setActive(hit);
    }
  };
  return <span className={`lk-picker ${className}`} ref={root} data-open={open}>
    <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-label={label} onClick={() => setOpen(o => !o)} onKeyDown={onKey}>
      {value ? render(value) : '…'}<svg className="lk-picker-caret" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
    </button>
    {open && <ul role="listbox" id={listId} aria-label={label} className="lk-picker-list" aria-activedescendant={`${listId}-${active}`}>
      {items.map((item, i) => <li key={item.id} id={`${listId}-${i}`} data-i={i} role="option" aria-selected={item.id === value?.id} data-active={i === active}
        onPointerEnter={() => setActive(i)} onClick={() => choose(i)}>{(renderOption || render)(item)}</li>)}
    </ul>}
  </span>;
}

// ---------- custom sliders (native inputs underneath: keyboard + screen readers) ----------
export function DualRange({ min, max, step = 1, value, onChange, format, label }: {
  min: number; max: number; step?: number; value: [number, number]; onChange: (v: [number, number]) => void; format: (n: number) => string; label: string;
}) {
  const span = Math.max(1, max - min);
  const a = (value[0] - min) / span; const b = (value[1] - min) / span;
  return <div className="lk-range lk-range-dual" style={{ ['--a' as string]: a, ['--b' as string]: b }}>
    <div className="lk-range-head"><span>{label}</span><b>{format(value[0])} تا {format(value[1])}</b></div>
    <div className="lk-range-track">
      <i className="lk-range-fill" />
      <input type="range" min={min} max={max} step={step} value={value[0]} aria-label={`${label}، کمینه`} aria-valuetext={format(value[0])}
        onChange={e => onChange([Math.min(Number(e.target.value), value[1] - step), value[1]])} />
      <input type="range" min={min} max={max} step={step} value={value[1]} aria-label={`${label}، بیشینه`} aria-valuetext={format(value[1])}
        onChange={e => onChange([value[0], Math.max(Number(e.target.value), value[0] + step)])} />
      <output style={{ ['--p' as string]: a }}>{format(value[0])}</output>
      <output style={{ ['--p' as string]: b }}>{format(value[1])}</output>
    </div>
  </div>;
}

export function TickRange({ min, max, value, onChange, format, label }: { min: number; max: number; value: number; onChange: (v: number) => void; format: (n: number) => string; label: string }) {
  const span = Math.max(1, max - min);
  const p = (value - min) / span;
  const all = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const ticks = all.length > 12 ? all.filter((t, i) => i % Math.ceil(all.length / 10) === 0 || t === max) : all;
  return <div className="lk-range lk-range-tick" style={{ ['--b' as string]: p, ['--a' as string]: 0 }}>
    <div className="lk-range-head"><span>{label}</span><b>{format(value)}</b></div>
    <div className="lk-range-track">
      <i className="lk-range-fill" />
      <input type="range" min={min} max={max} value={value} aria-label={label} aria-valuetext={format(value)} onChange={e => onChange(Number(e.target.value))} />
      <output style={{ ['--p' as string]: p }}>{format(value)}</output>
    </div>
    <div className="lk-ticks" aria-hidden="true">{ticks.map(t => <span key={t} data-on={t <= value} style={{ ['--p' as string]: (t - min) / span }}>{fa(t)}</span>)}</div>
  </div>;
}

export function Segmented<V extends string>({ options, value, onChange, label }: { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void; label: string }) {
  const i = Math.max(0, options.findIndex(o => o.value === value));
  return <div className="lk-seg" role="radiogroup" aria-label={label} style={{ ['--i' as string]: i, ['--n' as string]: options.length }}>
    <i className="lk-seg-thumb" aria-hidden="true" />
    {options.map(o => <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}
  </div>;
}
