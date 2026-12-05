'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { getServicePath } from '../../utils/serviceRoutes';
import type { Service, ServiceRequest } from '../../types';
import { useLook } from '../LookContext';
import { getRequestStatusLabel } from '../../utils/requestStatus';
import { getDue, formatDue, dueLeft } from '../../utils/due';
import { type LookHomeProps, CatalogState, fa, toman, FaqList, LookFooter, norm, useNow, supportStatus, SUPPORT_TEL, SUPPORT_LABEL } from '../shared';

// Look family: پیشخوان (Hub) — an app-style counter. A coloured band with
// search, a floating category bar, icon tiles per service, drawn promo cards
// and a bottom tab bar on phones. Tapping a tile opens its details (a side
// panel on desktop, a bottom sheet on phones) before you commit.
// The five palettes are separate look ids that share this component.

const P = 'M'; // svg path helper prefix (keeps the icon table compact)
const ICONS: Record<string, string> = {
  building: `${P}4 21V5l8-3 8 3v16M9 21v-4h6v4M8 8h2M14 8h2M8 12h2M14 12h2M2 21h20`,
  card: `${P}3 6h18v12H3zM3 10h18M7 15h4`,
  receipt: `${P}6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h3`,
  fuel: `${P}4 21V4h9v17M3 21h11M7 8h3M13 9l4 3v6a1.5 1.5 0 003 0V9l-3-3`,
  screen: `${P}3 4h18v12H3zM8 20h8M12 16v4M7 9l2 2 4-4`,
  megaphone: `${P}3 10v4l11 5V5zM14 8h3a4 4 0 010 8h-3M6 15l1 5h3l-1-4`,
  briefcase: `${P}3 7h18v13H3zM9 7V4h6v3M3 12h18`,
  stamp: `${P}9 3h6v6l-1 3h5v4H5v-4h5L9 9zM5 20h14`,
  car: `${P}3 16v-4l2-5h14l2 5v4zM3 16v3h3v-3M18 16v3h3v-3M7 13h1M16 13h1`,
  doc: `${P}6 2h8l4 4v16H6zM14 2v4h4M9 12h6M9 16h6`,
  search: `${P}11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4`,
  track: `${P}12 2a7 7 0 017 7c0 5-7 13-7 13S5 14 5 9a7 7 0 017-7zM12 7a2 2 0 100 4 2 2 0 000-4z`,
  inbox: `${P}3 13l3-9h12l3 9v7H3zM3 13h5l1 3h6l1-3h5`,
  wallet: `${P}3 6h16v14H3zM3 6l12-3v3M15 12h6v4h-6z`,
  phone: `${P}5 3h4l2 5-3 2a12 12 0 006 6l2-3 5 2v4a2 2 0 01-2 2A17 17 0 013 5a2 2 0 012-2z`,
  home: `${P}3 11l9-8 9 8M5 9v12h14V9`,
  grid: `${P}4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z`,
  user: `${P}12 3a4 4 0 100 8 4 4 0 000-8zM4 21a8 8 0 0116 0`,
  bolt: `${P}13 2L4 14h7l-1 8 9-12h-7z`,
  tag: `${P}3 12V3h9l9 9-9 9zM8 8h.01`,
  list: `${P}8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01`,
  close: `${P}6 6l12 12M18 6L6 18`,
  sun: `${P}12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 8a4 4 0 100 8 4 4 0 000-8z`,
  moon: `${P}20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z`,
  folder: `${P}3 6h6l2 2h10v11H3zM3 10h18`,
  arrow: `${P}15 5l-7 7 7 7`,
};
export function Icon({ name, className }: { name: string; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name] || ICONS.doc} /></svg>;
}

const serviceIcon = (s: Service) => {
  const t = s.title + ' ' + s.id;
  if (/شرکت|company/.test(t)) return 'building';
  if (/بازرگانی|trade/.test(t)) return 'card';
  if (/مالیات|tax/.test(t)) return 'receipt';
  if (/سوخت|fuel/.test(t)) return 'fuel';
  if (/سامانه|portal/.test(t)) return 'screen';
  if (/اینفلوئنسر|رسانه|influencer/.test(t)) return 'megaphone';
  return 'doc';
};
const categoryIcon = (c: string) => /ثبت|حقوق/.test(c) ? 'stamp' : /بازرگانی|تجارت/.test(c) ? 'briefcase' : /مالیات/.test(c) ? 'receipt' : /حمل|نقل/.test(c) ? 'car' : /رسانه|تبلیغ/.test(c) ? 'megaphone' : 'doc';
const short = (n: number) => n >= 1_000_000 ? `${fa(Math.round(n / 100_000) / 10)} میلیون` : `${fa(Math.round(n / 1000))} هزار`;

function Tile({ s, tone, onOpen, active }: { s: Service; tone: number; onOpen: (s: Service) => void; active: boolean }) {
  return <li><button type="button" className="hb-tile" data-tone={tone % 5} aria-pressed={active} onClick={() => onOpen(s)}>
    <span className="hb-glyph"><Icon name={serviceIcon(s)} /></span>
    <b>{s.title}</b>
    <small>{fa(s.estCompletionDays)} روز · {short(s.price)}</small>
  </button></li>;
}

function Detail({ s, tone, onClose }: { s: Service; tone: number; onClose?: () => void }) {
  const docs = s.requiredDocuments || [];
  return <div className="hb-detail" data-tone={tone % 5}>
    <div className="hb-detail-head">
      <span className="hb-glyph hb-glyph-lg"><Icon name={serviceIcon(s)} /></span>
      <div><small>{s.category}</small><h3>{s.title}</h3></div>
      {onClose && <button type="button" className="hb-x" onClick={onClose} aria-label="بستن"><Icon name="close" /></button>}
    </div>
    {s.description && <p className="hb-detail-desc">{s.description}</p>}
    <dl className="hb-detail-facts">
      <div><dt>هزینه</dt><dd>{toman(s.price)}</dd></div>
      <div><dt>زمان</dt><dd>{fa(s.estCompletionDays)} روز کاری</dd></div>
      <div><dt>مدارک</dt><dd>{fa(docs.length)} مورد</dd></div>
    </dl>
    {docs.length > 0 && <ul className="hb-detail-docs">{docs.map(d => <li key={d}><Icon name="doc" />{d}</li>)}</ul>}
    <div className="hb-detail-actions">
      <Link href={`${getServicePath(s)}/request`} className="hb-cta">ثبت درخواست</Link>
      <Link href={getServicePath(s)} className="hb-ghost">صفحهٔ کامل خدمت</Link>
    </div>
  </div>;
}

function MyCases({ requests, services }: { requests: ServiceRequest[]; services: Service[] }) {
  const title = (id: string) => services.find(s => s.id === id)?.title || 'خدمت';
  const list = [...requests].reverse().slice(0, 4);
  return <section className="hb-card hb-mine" aria-labelledby="hb-mine-title">
    <div className="hb-card-head"><h2 id="hb-mine-title"><Icon name="folder" />پرونده‌های من</h2><Link href="/dashboard">همه در کارتابل</Link></div>
    {list.length ? <ul>{list.map(r => { const due = getDue(r); const open = !['completed', 'rejected', 'cancelled'].includes(r.status); return <li key={r.id}><Link href="/dashboard">
      <span className="hb-mine-main"><b>{title(r.serviceId)}</b><small><bdi>{r.trackingCode}</bdi>{due && open ? <> · موعد {formatDue(due)}</> : null}</small></span>
      <span className={`hb-pill${r.status === 'completed' ? ' is-done' : r.status === 'waiting_for_documents' ? ' is-warn' : ''}`}>{getRequestStatusLabel(r.status)}</span>
      {due && open && <em className={dueLeft(due).late ? 'is-late' : ''}>{dueLeft(due).text}</em>}
    </Link></li>; })}</ul> : <p className="hb-empty">هنوز پرونده‌ای ثبت نکرده‌اید. یک خدمت را از بالا انتخاب کنید.</p>}
  </section>;
}

export default function Hub({ services, categories, loading, error, onRetry, tracking, faqs, steps, user, onOpenAuth, requests }: LookHomeProps) {
  const { resolvedMode, setTheme } = useLook();
  const now = useNow(60000);
  const status = now ? supportStatus(now) : null;
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Service | null>(null);
  const [sheet, setSheet] = useState(false);
  const [activeCat, setActiveCat] = useState(-1);
  const promoRef = useRef<HTMLDivElement>(null);
  const [promo, setPromo] = useState(0);
  const toneOf = (s: Service) => Math.max(0, categories.indexOf(s.category));
  const current = picked || services[0] || null;
  const accountPath = user && user.role !== 'customer' ? '/admin' : '/dashboard';

  const results = useMemo(() => q.trim() ? services.filter(s => norm(s.title + ' ' + s.category + ' ' + (s.description || '')).includes(norm(q))) : [], [q, services]);
  const fastest = useMemo(() => [...services].sort((a, b) => a.estCompletionDays - b.estCompletionDays)[0], [services]);
  const cheapest = useMemo(() => [...services].sort((a, b) => a.price - b.price)[0], [services]);

  const open = (s: Service) => { setPicked(s); if (window.matchMedia('(max-width: 1023px)').matches) setSheet(true); };
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSheet(false); };
    document.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [sheet]);

  // Category bar follows the section in view.
  useEffect(() => {
    const els = categories.map((_, i) => document.getElementById(`hb-cat-${i}`)).filter(Boolean) as HTMLElement[];
    if (!els.length) return;
    const io = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) setActiveCat(Number((e.target as HTMLElement).dataset.i));
    }, { rootMargin: '-45% 0px -50% 0px' });
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [categories, q]);

  useEffect(() => { if (promoRef.current) promoRef.current.scrollLeft = 0; }, [services.length]);
  const onPromoScroll = () => {
    const el = promoRef.current; if (!el) return;
    const w = (el.firstElementChild as HTMLElement | null)?.offsetWidth || 1;
    setPromo(Math.round(Math.abs(el.scrollLeft) / (w + 16)));
  };
  const goPromo = (i: number) => {
    const el = promoRef.current; if (!el) return;
    const card = el.children[i] as HTMLElement | undefined; card?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
  };

  const promos = [
    fastest && { key: 'fast', icon: 'bolt', kicker: 'سریع‌ترین خدمت', title: fastest.title, text: `در ${fa(fastest.estCompletionDays)} روز کاری، با ${toman(fastest.price)}`, s: fastest },
    cheapest && cheapest !== fastest && { key: 'cheap', icon: 'tag', kicker: 'کم‌هزینه‌ترین', title: cheapest.title, text: `از ${toman(cheapest.price)} و ${fa(cheapest.estCompletionDays)} روز کاری`, s: cheapest },
    { key: 'track', icon: 'track', kicker: 'درخواست ثبت کرده‌اید؟', title: 'پیگیری با کد رهگیری', text: 'وضعیت هر مرحله را بدون تماس ببینید', href: '/tracking' },
    { key: 'docs', icon: 'list', kicker: 'پیش از ثبت', title: 'مدارک را یک‌جا ببینید', text: 'هر خدمت را بزنید؛ فهرست مدارکش باز می‌شود', href: '#hb-all' },
  ].filter(Boolean) as { key: string; icon: string; kicker: string; title: string; text: string; s?: Service; href?: string }[];

  return <div className="lk lk-hub">
    <header className="hb-band">
      <div className="hb-bar">
        <Link href="/" className="hb-brand" aria-label="امیرانت، صفحهٔ اصلی"><span className="hb-mark" aria-hidden="true">ا</span><b>امیرانت</b></Link>
        <nav className="hb-links" aria-label="ناوبری اصلی">
          <Link href="/services">همهٔ خدمات</Link><Link href="/tracking">پیگیری</Link><a href="#steps">روند کار</a><a href="#faq">پرسش‌ها</a>
        </nav>
        <button type="button" className="hb-mode" onClick={() => setTheme({ mode: resolvedMode === 'dark' ? 'light' : 'dark' })} aria-label={resolvedMode === 'dark' ? 'حالت روشن' : 'حالت تیره'} title={resolvedMode === 'dark' ? 'حالت روشن' : 'حالت تیره'}><Icon name={resolvedMode === 'dark' ? 'sun' : 'moon'} /></button>
        {user ? <Link href={accountPath} className="hb-account"><Icon name="user" />{user.firstName || 'کارتابل'}</Link>
          : <button type="button" className="hb-account" onClick={onOpenAuth}><Icon name="user" />ورود</button>}
      </div>
      <div className="hb-hello">
        <h1>کار اداری‌تان را از همین‌جا ثبت کنید.</h1>
        <p>{status ? <><i className={status.open ? 'is-open' : ''} aria-hidden="true" />{status.text}</> : ' '}</p>
      </div>
      <label className="hb-search">
        <Icon name="search" /><span className="st-sr">جستجوی خدمت</span>
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="جستجو: مالیات، کارت سوخت، ثبت شرکت…" />
      </label>
    </header>

    <nav className="hb-cats" aria-label="دسته‌ها">
      <ul>{categories.map((c, i) => <li key={c}><a href={`#hb-cat-${i}`} data-tone={i % 5} aria-current={activeCat === i ? 'true' : undefined} onClick={() => setQ('')}>
        <span className="hb-glyph"><Icon name={categoryIcon(c)} /></span><span>{c}</span></a></li>)}</ul>
    </nav>

    <div className="hb-layout">
      <main className="hb-main">
        {q.trim() ? <section className="hb-card" aria-labelledby="hb-results-title">
          <h2 id="hb-results-title">{results.length ? `${fa(results.length)} نتیجه برای «${q}»` : `نتیجه‌ای برای «${q}» نیست`}</h2>
          {results.length ? <ul className="hb-grid">{results.map(s => <Tile key={s.id} s={s} tone={toneOf(s)} onOpen={open} active={picked?.id === s.id} />)}</ul>
            : <p className="hb-empty">املای دیگری امتحان کنید یا <Link href="/services">همهٔ خدمات</Link> را ببینید.</p>}
        </section> : <>
          <section className="hb-card" id="hb-all" aria-labelledby="hb-all-title">
            <div className="hb-card-head"><h2 id="hb-all-title">خدمات پرکاربرد</h2><Link href="/services">همه</Link></div>
            <CatalogState loading={loading} error={error} onRetry={onRetry} empty={!services.length} />
            <ul className="hb-grid">
              {services.map(s => <Tile key={s.id} s={s} tone={toneOf(s)} onOpen={open} active={picked?.id === s.id} />)}
              <li><Link href="/tracking" className="hb-tile hb-tile-util"><span className="hb-glyph"><Icon name="track" /></span><b>پیگیری درخواست</b><small>با کد رهگیری</small></Link></li>
              <li><Link href={user ? accountPath : '/dashboard'} className="hb-tile hb-tile-util"><span className="hb-glyph"><Icon name="inbox" /></span><b>درخواست‌های من</b><small>کارتابل</small></Link></li>
            </ul>
          </section>

          <section className="hb-promos" aria-label="پیشنهادها">
            <div className="hb-promo-track" ref={promoRef} onScroll={onPromoScroll}>
              {promos.map((p, i) => {
                const body = <><span className="hb-promo-icon"><Icon name={p.icon} /></span><small>{p.kicker}</small><b>{p.title}</b><span>{p.text}</span><em>{p.s ? 'مشاهده' : 'برو'}<Icon name="arrow" /></em></>;
                return <div key={p.key} className="hb-promo" data-tone={i % 4}>
                  {p.s ? <button type="button" onClick={() => open(p.s!)}>{body}</button> : <a href={p.href}>{body}</a>}
                </div>;
              })}
            </div>
            <div className="hb-dots" role="tablist" aria-label="پیشنهادها">{promos.map((p, i) => <button key={p.key} type="button" role="tab" aria-selected={promo === i} aria-label={`پیشنهاد ${fa(i + 1)}`} onClick={() => goPromo(i)} />)}</div>
          </section>

          {categories.map((c, i) => { const list = services.filter(s => s.category === c); return <section key={c} className="hb-card hb-cat" id={`hb-cat-${i}`} data-i={i} aria-labelledby={`hb-cat-title-${i}`}>
            <div className="hb-card-head"><h2 id={`hb-cat-title-${i}`}><span className="hb-dot" data-tone={i % 5} aria-hidden="true" />{c}</h2><small>{fa(list.length)} خدمت</small></div>
            <ul className="hb-grid hb-grid-wide">{list.map(s => <Tile key={s.id} s={s} tone={i} onOpen={open} active={picked?.id === s.id} />)}</ul>
          </section>; })}
        </>}

        <section className="hb-card hb-steps" id="steps" aria-labelledby="hb-steps-title">
          <h2 id="hb-steps-title">از ثبت تا تحویل</h2>
          <ol>{steps.map((st, i) => <li key={st.title}><span>{fa(i + 1)}</span><b>{st.title}</b><p>{st.text}</p></li>)}</ol>
        </section>
        {user && user.role === 'customer' && <MyCases requests={requests.filter(r => r.customerId === user.id)} services={services} />}
        <div className="hb-card hb-tracking" id="tracking">{tracking}</div>
        <section className="hb-card hb-faq" id="faq" aria-labelledby="hb-faq-title"><h2 id="hb-faq-title">پرسش‌های متداول</h2><FaqList faqs={faqs} /></section>
      </main>

      <aside className="hb-aside" aria-label="جزئیات خدمت انتخاب‌شده">
        {current ? <><p className="hb-aside-label">پیش‌نمایش درخواست</p><Detail s={current} tone={toneOf(current)} /></> : null}
        <a className="hb-support" href={`tel:${SUPPORT_TEL}`}><Icon name="phone" /><span><small>پشتیبانی</small><b dir="ltr">{SUPPORT_LABEL}</b></span></a>
      </aside>
    </div>

    <LookFooter />

    <div className={`hb-sheet${sheet ? ' is-open' : ''}`} aria-hidden={!sheet}>
      <button type="button" className="hb-scrim" tabIndex={-1} aria-label="بستن" onClick={() => setSheet(false)} />
      <div className="hb-sheet-body" role="dialog" aria-modal="true" aria-label={current?.title}>
        <span className="hb-grab" aria-hidden="true" />
        {current && sheet && <Detail s={current} tone={toneOf(current)} onClose={() => setSheet(false)} />}
      </div>
    </div>

    <nav className="hb-tabbar" aria-label="ناوبری پایین">
      <Link href="/" aria-current="page"><Icon name="home" /><span>خانه</span></Link>
      <Link href="/services"><Icon name="grid" /><span>خدمات</span></Link>
      <Link href="/tracking"><Icon name="track" /><span>پیگیری</span></Link>
      <Link href={user ? accountPath : '/dashboard'}><Icon name="user" /><span>کارتابل</span></Link>
    </nav>
  </div>;
}
