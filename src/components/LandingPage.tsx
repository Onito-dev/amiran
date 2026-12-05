import { getRequestStatusLabel } from '../utils/requestStatus';
import React, { useState } from 'react';
import Link from 'next/link';
import { getServicePath } from '../utils/serviceRoutes';
import { ArrowLeft, ArrowUpLeft, Search, FileText, Headphones, ChevronDown, LoaderCircle, CircleCheck, Layers3, CircleHelp } from 'lucide-react';
import type { User, Service, PublicTracking, ServiceRequest } from '../types';
import { formatNumber } from '../utils/jalali';
import { apiFetch } from '../utils/api';
import PageHeading from './PageHeading';
import { getServiceIcon } from '../utils/serviceIcons';
import { useLook } from '../looks/LookContext';
import { LOOK_HOMES } from '../looks/homes';

interface Props {
  trackingOnly?: boolean; services: Service[]; categories: string[]; loading: boolean; error: boolean;
  onRetry: () => void; onSearch: (term: string) => void; onExplore: () => void; onSelectService: (service: Service) => void;
  user?: User | null; onOpenAuth?: () => void; requests?: ServiceRequest[];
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

export default function LandingPage({ trackingOnly = false, services, categories, loading, error, onRetry, onSearch, onExplore, onSelectService, user = null, onOpenAuth = () => {}, requests = [] }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('همه');
  const [code, setCode] = useState('');
  const [tracking, setTracking] = useState<PublicTracking | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { look } = useLook();
  const active = services.filter(s => s.isActive !== false);
  const filtered = active.filter(s => category === 'همه' || s.category === category);
  const groups = Array.from(new Set(filtered.map(service => service.category || 'سایر خدمات')));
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
  const trackingSection = <section id="quick-tracking" className="tracking-section">
    <div className="tracking-panel app-panel">
      <div className="tracking-copy"><span className="tracking-symbol"><Search size={24} aria-hidden="true" /></span><div><span className="section-kicker">بدون نیاز به ورود</span><h2>از پرونده‌تان خبر بگیرید</h2><p>کد رهگیری را وارد کنید تا آخرین وضعیت درخواست نمایش داده شود.</p></div></div>
      <div className="tracking-form-area"><form onSubmit={track}><label htmlFor="home-tracking">کد رهگیری پرونده</label><div className="tracking-input-row"><input id="home-tracking" dir="ltr" placeholder="کد رهگیری" value={code} onChange={event => setCode(event.target.value)} required autoComplete="off" aria-describedby="tracking-hint" /><button className="primary-button" disabled={busy}>{busy ? <LoaderCircle className="animate-spin" size={18} aria-hidden="true" /> : <ArrowLeft size={18} aria-hidden="true" />}<span>{busy ? 'در حال بررسی…' : 'پیگیری درخواست'}</span></button></div><p id="tracking-hint" className="field-hint">کد رهگیری پس از ثبت درخواست در اختیار شما قرار می‌گیرد.</p></form>
        <div aria-live="polite" aria-atomic="true">{message && <p className="tracking-error">{message}</p>}{tracking && <div className="tracking-detail"><div className="tracking-result"><CircleCheck size={20} aria-hidden="true" /><span>پرونده <b dir="ltr">{tracking.trackingCode}</b><strong>{statuses[tracking.status] || getRequestStatusLabel(tracking.status)}</strong></span></div><h3>{tracking.serviceTitle}</h3><p>آخرین به‌روزرسانی: {tracking.updatedAt}</p>{tracking.notes && <p>{tracking.notes}</p>}<details open><summary>روند بررسی پرونده <ChevronDown size={16} aria-hidden="true" /></summary><ol>{tracking.timeline.map((item, index) => <li key={index} className={item.done ? 'done' : ''}><span>{item.done ? <CheckIcon /> : formatNumber(index + 1)}</span><div><b>{item.phase}</b><small>{item.done ? 'انجام‌شده' : 'مرحله فعلی'} · {item.timestamp}</small></div></li>)}</ol></details></div>}</div>
      </div>
    </div>
  </section>;

  if (trackingOnly) return <div className="app-page tracking-page">
    <PageHeading eyebrow="درخواست‌های شما" title="پیگیری درخواست" description="از آخرین وضعیت پرونده و مرحلهٔ بعدی آن مطلع شوید." action={<Link href="/dashboard" className="secondary-button"><FileText size={17} aria-hidden="true" />مشاهده کارتابل من</Link>} />
    {trackingSection}
    <div className="tracking-help-grid"><div className="app-panel"><FileText size={23} aria-hidden="true" /><h2>کد رهگیری را پیدا نمی‌کنید؟</h2><p>وارد کارتابل شوید و درخواست‌های ثبت‌شدهٔ خود را ببینید.</p><Link href="/dashboard" className="text-button">رفتن به کارتابل <ArrowLeft size={16} aria-hidden="true" /></Link></div><div className="app-panel"><Headphones size={23} aria-hidden="true" /><h2>به راهنمایی نیاز دارید؟</h2><p>برای پیگیری یا تکمیل مدارک با پشتیبانی صحبت کنید.</p><a className="text-button" href="tel:02188990011">تماس با پشتیبانی <ArrowLeft size={16} aria-hidden="true" /></a></div></div>
  </div>;

  // Every look except the original brings its own home composition; the
  // tracking form and its logic are shared.
  const LookHome = look !== 'original' ? LOOK_HOMES[look] : undefined;
  if (LookHome && !trackingOnly) return <LookHome services={active} categories={categories.filter(c => c !== 'همه')} loading={loading} error={error} onRetry={onRetry} onSearch={onSearch} onExplore={onExplore} tracking={trackingSection} faqs={faqs} steps={steps} user={user} onOpenAuth={onOpenAuth} requests={requests} />;

  return <div className="landing app-page service-directory-home">
    <section className="home-hero">
      <div className="hero-copy"><span className="section-kicker">پیشخوان خدمات اداری و ثبتی</span><h1>کارهای اداری‌تان، <span>یک‌جا.</span></h1><p>خدمت را انتخاب کنید، مدارک را بفرستید و ادامهٔ کار را از همین‌جا دنبال کنید.</p><div className="desk-facts">{!loading && !error && <><span><Layers3 size={16} aria-hidden="true" />{formatNumber(active.length)} خدمت فعال</span><span>{formatNumber(categories.filter(c => c !== 'همه').length)} دسته‌بندی</span></>}</div></div>
      <div className="hero-desk app-panel"><label htmlFor="home-search" className="desk-label">چه کاری برایتان انجام دهیم؟</label><form className="hero-search" role="search" onSubmit={event => { event.preventDefault(); query.trim() ? onSearch(query.trim()) : onExplore(); }}><Search size={20} aria-hidden="true" /><input id="home-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="نام خدمت یا موضوع درخواست…" /><button className="primary-button" type="submit">جستجو <ArrowLeft size={17} aria-hidden="true" /></button></form>{active.length > 0 && <div className="quick-search"><span>دسترسی سریع:</span>{active.slice(0, 2).map(service => <Link key={service.id} href={getServicePath(service)}>{service.title}<ArrowUpLeft size={13} aria-hidden="true" /></Link>)}</div>}</div>
    </section>
    {!loading && !error && active.length > 0 && <section className="directory-shortcuts app-panel" aria-labelledby="shortcut-title"><div className="directory-group-heading"><h2 id="shortcut-title">دسترسی سریع به خدمات</h2><Link href="/services" className="text-button">مشاهده همه <ArrowLeft size={16} aria-hidden="true" /></Link></div><div className="directory-icon-grid">{active.slice(0, 8).map(service => <HomeServiceLink key={service.id} service={service} />)}</div></section>}
    <section id="services-catalog" className="services-section"><div className="section-heading"><div><h2>خدمات در دسترس</h2><p>از انتخاب خدمت تا دریافت نتیجه، در یک مسیر روشن.</p></div><Link className="text-button" href="/services">همه خدمات <ArrowLeft size={17} aria-hidden="true" /></Link></div>
      <div className="category-tabs" aria-label="فیلتر دسته‌بندی خدمات">{['همه', ...Array.from(new Set(categories.filter(c => c !== 'همه')))].map(c => <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)} className={category === c ? 'active' : ''}>{c === 'همه' ? <><Layers3 size={16} aria-hidden="true" />همه خدمات</> : c}</button>)}</div>
      <div className="catalog-meta" role="status">{loading ? 'در حال دریافت فهرست خدمات…' : error ? 'فهرست خدمات در دسترس نیست' : formatNumber(filtered.length) + ' خدمت در این دسته'}<span className="catalog-meta-hint">هزینه و زمان تقریبی، پیش از ثبت درخواست</span></div>
      {loading ? <div className="home-service-grid" aria-busy="true" aria-label="در حال دریافت خدمات">{[1,2,3,4].map(i => <div className="service-skeleton" key={i}><span /><span /><span /></div>)}</div>
      : error ? <div className="catalog-feedback app-panel" role="status"><CircleHelp size={28} aria-hidden="true" /><h3>دریافت خدمات ممکن نشد</h3><p>ارتباط با سامانه را دوباره امتحان کنید.</p><button className="secondary-button" onClick={onRetry}>تلاش دوباره</button></div>
      : filtered.length ? <div className="directory-groups">{groups.map(group => <section key={group} className="directory-group app-panel"><div className="directory-group-heading"><h3>{group}</h3><span>{formatNumber(filtered.filter(service => (service.category || 'سایر خدمات') === group).length)} خدمت</span></div><div className="directory-icon-grid">{filtered.filter(service => (service.category || 'سایر خدمات') === group).map(service => <HomeServiceLink key={service.id} service={service} />)}</div></section>)}</div>
      : <div className="catalog-feedback app-panel"><Search size={28} aria-hidden="true" /><h3>خدمتی در این دسته وجود ندارد</h3><button className="text-button" onClick={() => setCategory('همه')}>مشاهده همه خدمات</button></div>}
    </section>
    {trackingSection}
    <section id="how-it-works" className="steps-section"><div className="section-heading"><div><span className="section-kicker">از درخواست تا نتیجه</span><h2>چهار قدم تا انجام کار</h2></div><span className="section-caption">همهٔ مراحل، از همین پیشخوان</span></div><ol className="steps-grid">{steps.map(({ title, text }, index) => <li key={title}><span className="process-number">{formatNumber(index + 1).padStart(2, '۰')}</span><h3>{title}</h3><p>{text}</p></li>)}</ol></section>
    <section id="faq" className="faq-section app-panel"><div className="faq-intro"><span className="section-kicker">پیش از شروع بدانید</span><h2>پرسش‌های متداول</h2><p>پاسخ چند سؤال دربارهٔ ثبت درخواست و پیگیری خدمات.</p><a href="tel:02188990011" className="text-button"><Headphones size={18} aria-hidden="true" />ارتباط با پشتیبانی</a></div><div className="faq-list">{faqs.map(([question, answer]) => <details key={question}><summary>{question}<ChevronDown size={17} aria-hidden="true" /></summary><p>{answer}</p></details>)}</div></section>
  </div>;
}
function CheckIcon() { return <CircleCheck size={16} aria-hidden="true" />; }
function HomeServiceLink({ service }: { service: Service }) {
  const Icon = getServiceIcon(service.icon);
  return <Link className="directory-service" href={getServicePath(service)}><span className="directory-service-icon"><Icon size={28} strokeWidth={1.6} aria-hidden="true" /></span><span>{service.title}</span></Link>;
}
