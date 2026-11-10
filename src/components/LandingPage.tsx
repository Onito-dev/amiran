import { getRequestStatusLabel } from '../utils/requestStatus';
import React, { useState } from 'react';
import Link from 'next/link';
import { getServicePath } from '../utils/serviceRoutes';
import { ArrowLeft, ArrowUpLeft, Search, FileText, Clock3, Headphones, ChevronDown, LoaderCircle, CircleCheck, Layers3, CircleHelp } from 'lucide-react';
import type { Service, PublicTracking } from '../types';
import { getServiceIcon } from '../utils/serviceIcons';
import { formatNumber, formatPrice } from '../utils/jalali';
import { apiFetch } from '../utils/api';

interface Props {
  trackingOnly?: boolean; services: Service[]; categories: string[]; loading: boolean; error: boolean;
  onRetry: () => void; onSearch: (term: string) => void; onExplore: () => void; onSelectService: (service: Service) => void;
}
const statuses: Record<string, string> = { pending: 'در انتظار بررسی', waiting_for_documents: 'نیازمند تکمیل مدارک', under_review: 'بررسی کارشناسی', in_progress: 'در حال انجام', completed: 'تکمیل و تحویل', rejected: 'رد شده', cancelled: 'لغو شده' };
const faqs = [
  ['چطور درخواست خود را ثبت کنم؟', 'خدمت مورد نیاز را انتخاب کنید و مدارک، هزینه و زمان تقریبی آن را ببینید. سپس با شماره همراه وارد شوید، فرم درخواست را تکمیل و مدارک را بارگذاری کنید.'],
  ['برای پیگیری پرونده باید وارد حساب شوم؟', 'خیر. با کد رهگیری می‌توانید وضعیت کلی پرونده را در همین صفحه ببینید. برای مشاهده مدارک و گفتگو با کارشناس، وارد حساب کاربری شوید.'],
  ['هزینه و زمان انجام خدمت را کجا ببینم؟', 'هزینه و زمان تخمینی در صفحه هر خدمت نمایش داده می‌شود. پیش از ثبت درخواست، جزئیات و مدارک لازم را بررسی کنید. زمان نهایی به نوع خدمت و تکمیل مدارک بستگی دارد.'],
  ['اگر مدارکم ناقص باشد چه می‌شود؟', 'کارشناس موارد نیازمند اصلاح را در پرونده مشخص می‌کند. از کارتابل خود مدارک را تکمیل کنید و ادامه بررسی را پیگیری کنید.'],
];
const steps = [
  { title: 'انتخاب خدمت', text: 'مدارک لازم، هزینه و زمان تقریبی را ببینید.' },
  { title: 'ثبت و ارسال مدارک', text: 'وارد شوید و درخواست خود را تکمیل کنید.' },
  { title: 'بررسی کارشناس', text: 'پیام‌ها و روند انجام کار را در کارتابل دنبال کنید.' },
  { title: 'دریافت نتیجه', text: 'اسناد نهایی را از کارتابل خود دریافت کنید.' },
];

export default function LandingPage({ trackingOnly = false, services, categories, loading, error, onRetry, onSearch, onExplore, onSelectService }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('همه');
  const [code, setCode] = useState('');
  const [tracking, setTracking] = useState<PublicTracking | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const active = services.filter(s => s.isActive !== false);
  const filtered = active.filter(s => category === 'همه' || s.category === category);
  const visible = filtered.slice(0, 6);
  async function track(event: React.FormEvent) {
    event.preventDefault(); if (busy) return;
    const normalized = code.trim().replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit >= '۰' ? 1776 : 1632)));
    if (!normalized) return;
    setBusy(true); setTracking(null); setMessage('');
    try {
      const response = await apiFetch(`/api/v1/track/${encodeURIComponent(normalized)}`, { auth: false });
      const data = await response.json();
      if (response.ok && data.tracking) setTracking(data.tracking);
      else setMessage(response.status === 404 ? 'پرونده‌ای با این کد پیدا نشد. کد رهگیری را بررسی کنید.' : data.error || 'دریافت وضعیت ممکن نشد. دوباره تلاش کنید.');
    } catch { setMessage('ارتباط با سامانه برقرار نشد. دوباره تلاش کنید.'); }
    finally { setBusy(false); }
  }
  const trackingSection = (<section id="quick-tracking" className="home-container tracking-section"><div className="tracking-panel"><div className="tracking-copy"><span className="tracking-symbol"><Search size={25} /></span><div><span className="section-kicker">از پرونده‌تان خبر بگیرید</span><h2>درخواست شما به کجا رسید؟</h2><p>کد رهگیری را وارد کنید؛ بدون نیاز به ورود به حساب.</p></div></div><div className="tracking-form-area"><form onSubmit={track}><label htmlFor="home-tracking">کد رهگیری پرونده</label><div className="tracking-input-row"><input id="home-tracking" dir="ltr" placeholder="کد رهگیری را وارد کنید" value={code} onChange={e => setCode(e.target.value)} required autoComplete="off" /><button className="primary-button" disabled={busy}>{busy ? <LoaderCircle className="animate-spin" size={18} /> : <Search size={18} />}<span>{busy ? 'در حال بررسی' : 'پیگیری'}</span></button></div></form><div aria-live="polite" aria-atomic="true">{message && <p className="tracking-error">{message}</p>}{tracking && <div className="tracking-result"><CircleCheck size={18} /><span>وضعیت پرونده <b dir="ltr">{tracking.trackingCode}</b>: <strong>{statuses[tracking.status] || getRequestStatusLabel(tracking.status)}</strong></span></div>}{tracking && <div className="tracking-detail"><p>{tracking.serviceTitle}</p><p>آخرین به‌روزرسانی: {tracking.updatedAt}</p>{tracking.notes && <p>{tracking.notes}</p>}<details><summary>روند بررسی پرونده <ChevronDown size={15} /></summary><ol>{tracking.timeline.map((item, i) => <li key={i}><span>{item.done ? 'انجام‌شده' : 'مرحله فعلی'}: {item.phase}</span><small>{item.timestamp}</small></li>)}</ol></details></div>}</div></div></div></section>);
  if (trackingOnly) return <div className="landing tracking-page"><div className="home-container"><h1>پیگیری درخواست</h1><p>با کد رهگیری از آخرین وضعیت پرونده خود مطلع شوید.</p></div>{trackingSection}</div>;
  return <div className="landing">
    <section className="home-hero"><div className="home-container hero-grid">
      <div className="hero-copy">
        <div className="eyebrow"><span aria-hidden="true" /> پیشخوان خدمات اداری و ثبتی</div>
        <h1>کار اداری دارید؟<br /> <span>از اینجا شروع کنید.</span></h1>
        <p className="hero-description">خدمت مورد نیازتان را پیدا کنید، مدارک را آنلاین بفرستید و پرونده را با کارشناس پیش ببرید.</p>
      </div>
      <div className="hero-desk">
        <label htmlFor="home-search" className="desk-label">دنبال چه خدمتی هستید؟</label>
        <form className="hero-search" role="search" onSubmit={e => { e.preventDefault(); query.trim() ? onSearch(query.trim()) : onExplore(); }}>
          <Search aria-hidden="true" size={21} />
          <input id="home-search" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="نام خدمت یا موضوع درخواست…" />
          <button className="primary-button" type="submit">جستجو <ArrowLeft aria-hidden="true" size={17} /></button>
        </form>
        {active.length > 0 && <div className="quick-search"><span>یا مستقیم بروید به</span>{active.slice(0, 2).map(s => <Link key={s.id} href={getServicePath(s)}>{s.title}<ArrowUpLeft aria-hidden="true" size={14} /></Link>)}</div>}
        <Link className="desk-tracking" href="/tracking"><FileText aria-hidden="true" size={20} /><span><b>پیگیری درخواست قبلی</b><small>با کد رهگیری، بدون ورود به حساب</small></span><ArrowLeft aria-hidden="true" size={18} /></Link>
      </div>
    </div></section>

    <section id="services-catalog" className="home-container services-section">
      <div className="section-heading"><div><span className="section-kicker">ثبت، استعلام و پیگیری</span><h2>خدمات و تعرفه‌ها</h2><p>جزئیات و مدارک هر خدمت را پیش از ثبت درخواست ببینید.</p></div><Link className="text-button" href="/services">همه خدمات <ArrowLeft aria-hidden="true" size={18} /></Link></div>
      <div className="category-tabs" aria-label="فیلتر دسته‌بندی خدمات">{['همه', ...categories.filter(c => c !== 'همه')].map(c => <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)} className={category === c ? 'active' : ''}>{c === 'همه' ? <><Layers3 size={16} /> همه خدمات</> : c}</button>)}</div>
      <div className="catalog-meta" role="status">{loading ? 'در حال دریافت فهرست خدمات…' : error ? 'فهرست خدمات در دسترس نیست' : `${formatNumber(filtered.length)} خدمت${filtered.length > visible.length ? ` · نمایش ${formatNumber(visible.length)} مورد` : ' در دسترس'}`}<span>هزینه و زمان تقریبی، پیش از ثبت درخواست</span></div>
      {loading ? (
        <div className="home-service-grid" aria-busy="true" aria-label="در حال دریافت خدمات">
          {[1, 2, 3, 4].map(i => <div key={i} className="service-skeleton"><span /><span /><span /></div>)}
        </div>
      ) : error ? (
        <div className="catalog-feedback" role="status">
          <CircleHelp aria-hidden="true" />
          <h3>دریافت خدمات ممکن نشد</h3>
          <p>ارتباط با سامانه را دوباره امتحان کنید.</p>
          <button className="secondary-button" onClick={onRetry}>تلاش دوباره</button>
        </div>
      ) : visible.length ? (
        <div className="home-service-grid">
          {visible.map((service, index) => {
            const Icon = getServiceIcon(service.icon);
            return (
              <Link key={service.id} href={getServicePath(service)} className="home-service-card">
                <div className="service-card-top">
                  <span className="service-index" aria-hidden="true">{formatNumber(index + 1).padStart(2, '۰')}</span>
                  <span className="service-category">{service.category}</span>
                  <span className="service-icon"><Icon aria-hidden="true" size={24} /></span>
                </div>
                <h3>{service.title}</h3>
                <p>{service.description}</p>
                <div className="service-card-bottom">
                  <div className="service-price"><small>هزینه خدمت</small><b>{formatPrice(service.price)}</b></div>
                  <span><Clock3 aria-hidden="true" size={14} /> {formatNumber(service.estCompletionDays)} روز کاری</span>
                  <span className="service-card-action">جزئیات و مدارک <ArrowUpLeft aria-hidden="true" size={19} /></span>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="catalog-feedback">
          <Search aria-hidden="true" />
          <h3>خدمتی در این دسته وجود ندارد</h3>
          <button className="text-button" onClick={() => setCategory('همه')}>مشاهده همه خدمات</button>
        </div>
      )}
      <div className="service-help"><span><CircleHelp size={18} /> نمی‌دانید از کجا شروع کنید؟</span><a href="tel:02188990011">با پشتیبانی صحبت کنید <ArrowLeft size={15} /></a></div>
    </section>
    {trackingSection}

    <section id="how-it-works" className="home-container steps-section"><div className="center-heading"><span className="section-kicker">از درخواست تا نتیجه</span><h2>روال کار روشن است.</h2><p>در هر مرحله بدانید پرونده کجاست و قدم بعدی چیست.</p></div><ol className="steps-grid">{steps.map(({ title, text }, i) => <li className="process-step" key={title}><span className="process-number" aria-hidden="true">{formatNumber(i + 1).padStart(2, '۰')}</span><h3>{title}</h3><p>{text}</p></li>)}</ol></section>
    <section id="faq" className="home-container faq-section"><div className="faq-intro"><span className="section-kicker">پیش از شروع بدانید</span><h2>پرسش‌های متداول</h2><p>پاسخ چند سؤال پرتکرار درباره ثبت درخواست و پیگیری خدمات در امیرانت.</p><a href="tel:02188990011" className="text-button"><Headphones size={18} /> ارتباط با پشتیبانی <ArrowLeft size={17} /></a></div><div className="faq-list">{faqs.map(([q, a], i) => <details key={q} open={i === 0 ? true : undefined}><summary>{q}<ChevronDown size={18} /></summary><p>{a}</p></details>)}</div></section>

  </div>;
}
