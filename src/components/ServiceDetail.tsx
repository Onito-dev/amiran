import React from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Clock3, FileText, Headphones, ShieldCheck } from 'lucide-react';
import type { Service } from '../types';
import { formatNumber, formatPrice } from '../utils/jalali';
import { getServiceIcon } from '../utils/serviceIcons';
import PageHeading from './PageHeading';

interface Props { service: Service; onBack: () => void; onStartRequest: () => void; isLoggedIn: boolean; }

export default function ServiceDetail({ service, onBack, onStartRequest, isLoggedIn }: Props) {
  const Icon = getServiceIcon(service.icon);
  const documents = Array.isArray(service.requiredDocuments) ? service.requiredDocuments : [];
  return <div className="app-page service-detail-page">
    <a className="back-link" href="/services" onClick={event => { event.preventDefault(); onBack(); }}><ArrowRight size={17} aria-hidden="true" />بازگشت</a>
    <div className="detail-heading"><span className="detail-service-icon"><Icon size={30} aria-hidden="true" /></span><PageHeading eyebrow={service.category} title={service.title} description={service.description} /></div>
    <div className="detail-layout">
      <div className="detail-content">
        <section className="app-panel detail-documents"><div className="panel-heading"><span className="panel-icon"><FileText size={21} aria-hidden="true" /></span><div><h2>مدارک مورد نیاز</h2><p>پیش از شروع، مدارک زیر را آماده کنید.</p></div><span className="count-label">{formatNumber(documents.length)} مدرک</span></div>
          {documents.length ? <ol className="document-checklist">{documents.map((document, index) => <li key={index}><span>{formatNumber(index + 1).padStart(2, '۰')}</span><b>{document}</b><Check size={17} aria-hidden="true" /></li>)}</ol> : <p className="empty-documents">مدرکی برای این خدمت در فهرست مشخص نشده است. جزئیات را با پشتیبانی بررسی کنید.</p>}
          <div className="document-note"><ShieldCheck size={19} aria-hidden="true" /><p>تصویر مدارک باید واضح و خوانا باشد. فایل‌ها را در مرحلهٔ ثبت درخواست بارگذاری می‌کنید.</p></div>
        </section>
        <section className="app-panel detail-process"><h2>مسیر درخواست شما</h2><ol>{[['ثبت اطلاعات', 'فرم خدمت و مدارک را تکمیل کنید.'], ['بررسی کارشناس', 'روند بررسی و پیام‌ها را در کارتابل ببینید.'], ['دریافت نتیجه', 'نتیجهٔ نهایی در پروندهٔ شما قرار می‌گیرد.']].map(([title, text], index) => <li key={title}><span>{formatNumber(index + 1)}</span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol></section>
        <section className="app-panel detail-faq"><h2>پیش از ثبت درخواست</h2><div className="faq-list">
          <details><summary>زمان انجام خدمت از چه زمانی محاسبه می‌شود؟<ChevronDown size={17} aria-hidden="true" /></summary><p>زمان تقریبی این خدمت {formatNumber(service.estCompletionDays)} روز کاری است. زمان نهایی به تأیید و تکمیل مدارک و روند بررسی پرونده بستگی دارد.</p></details>
          <details><summary>وضعیت پرونده را کجا ببینم؟<ChevronDown size={17} aria-hidden="true" /></summary><p>با کد رهگیری در صفحهٔ پیگیری درخواست، یا پس از ورود از کارتابل خود، روند پرونده و پیام‌های کارشناس را دنبال کنید.</p></details>
        </div></section>
      </div>
      <aside className="detail-summary app-panel" aria-label="هزینه و ثبت درخواست"><span className="section-kicker">خلاصهٔ خدمت</span><div className="detail-price"><span>هزینه خدمت</span><b>{formatPrice(service.price)}</b></div><div className="summary-line"><Clock3 size={18} aria-hidden="true" /><span>زمان تقریبی انجام</span><b>{formatNumber(service.estCompletionDays)} روز کاری</b></div><div className="summary-line"><FileText size={18} aria-hidden="true" /><span>مدارک مورد نیاز</span><b>{formatNumber(documents.length)} مورد</b></div><button className="primary-button" onClick={onStartRequest}>ثبت درخواست <ArrowLeft size={18} aria-hidden="true" /></button><p className="summary-hint">{isLoggedIn ? 'ابتدا اطلاعات و مدارک را تکمیل می‌کنید؛ سپس فاکتور را می‌بینید.' : 'برای ثبت درخواست، با شماره همراه وارد حساب خود شوید.'}</p><a className="summary-support" href="tel:02188990011"><Headphones size={18} aria-hidden="true" />سؤالی دارید؟ با ما تماس بگیرید</a></aside>
    </div>
  </div>;
}
