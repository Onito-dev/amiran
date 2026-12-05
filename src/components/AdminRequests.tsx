import { DueControl, CustomerCases } from './DueControl';
import React, { useState } from 'react';
import { ArrowRight, RefreshCw, ClipboardList } from 'lucide-react';
import { Service, ServiceRequest, User } from '../types';
import { apiFetch } from '../utils/api';
import { formatNumber, formatPrice } from '../utils/jalali';
import FileUploader from './FileUploader';

const statuses: Record<ServiceRequest['status'], string> = {
  pending: 'در انتظار بررسی', waiting_for_documents: 'نیازمند تکمیل مدارک',
  under_review: 'در حال بررسی', in_progress: 'در حال انجام', completed: 'تکمیل‌شده',
  rejected: 'ردشده', cancelled: 'لغوشده',
};
const control = 'w-full min-h-11 rounded-xl border border-slate-300 bg-white p-3 text-sm focus-visible:outline-2 focus-visible:outline-purple-700';
const button = 'min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold hover:bg-purple-50 focus-visible:outline-2 focus-visible:outline-purple-700 disabled:opacity-50';
type ResultFile = { name: string; url: string; fileType: string; size: string };
interface Props {
  requests: ServiceRequest[];
  services: Service[];
  currentUser: User;
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onUpdateStatus: (id: string, payload: any) => Promise<void> | void;
  onSendMessage: (id: string, content: string) => Promise<void> | void;
}

export default function AdminRequests({ requests, services, currentUser, loading, error, onRefresh, onUpdateStatus, onSendMessage }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [nextStatus, setNextStatus] = useState('');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<ResultFile | null>(null);
  const [uploading, setUploading] = useState(false);
  const [approvals, setApprovals] = useState<Record<string, { status: 'approved' | 'rejected'; feedback?: string }>>({});
  const [busy, setBusy] = useState(false);
  const [dueAt, setDueAt] = useState<string | null | undefined>(undefined);
  const [feedback, setFeedback] = useState<string | null>(null);
  const selected = requests.find(r => r.id === selectedId);
  const serviceTitle = (id: string) => services.find(s => s.id === id)?.title || 'خدمت بایگانی‌شده';
  const normalize = (value: string) => value.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).trim().toLowerCase();
  const filtered = requests.filter(r =>
    (ownerFilter === 'all' || (ownerFilter === 'mine' ? r.operatorId === currentUser.id : !r.operatorId && !['completed', 'rejected', 'cancelled'].includes(r.status))) &&
    (statusFilter === 'all' || r.status === statusFilter) &&
    (serviceFilter === 'all' || r.serviceId === serviceFilter) &&
    (paymentFilter === 'all' || (paymentFilter === 'refunded' ? r.invoice?.refunded : !r.invoice?.refunded && r.invoice?.status === paymentFilter)) &&
    normalize([r.trackingCode, r.customerName, r.customerPhone, serviceTitle(r.serviceId)].join(' ')).includes(normalize(query))
  ).slice().reverse();

  const open = (id: string | null) => {
    setSelectedId(id); setNextStatus(''); setDueAt(undefined); setNote(''); setMessage(''); setResult(null); setApprovals({}); setFeedback(null);
  };
  const perform = async (action: () => Promise<void> | void, success: string) => {
    setBusy(true); setFeedback(null);
    try { await action(); setFeedback(success); }
    catch (e) { setFeedback(e instanceof Error ? e.message : 'ثبت تغییرات انجام نشد. دوباره تلاش کنید.'); }
    finally { setBusy(false); }
  };
  const save = () => {
    if (!selected) return;
    void perform(async () => {
      if (!nextStatus && !note.trim() && !result && !Object.keys(approvals).length && dueAt === undefined) throw new Error('ابتدا تغییرات پرونده را مشخص کنید.');
      if (Object.values(approvals).some(a => a.status === 'rejected' && !a.feedback?.trim())) throw new Error('علت رد هر مدرک را وارد کنید.');
      await onUpdateStatus(selected.id, {
        ...(nextStatus ? { status: nextStatus } : {}),
        ...(note.trim() ? { messageText: note.trim() } : {}),
        ...(result ? { resultFile: result } : {}),
        ...(Object.keys(approvals).length ? { documentApprovals: approvals } : {}),
        ...(dueAt !== undefined ? { dueAt } : {}),
      });
      setNextStatus(''); setDueAt(undefined); setNote(''); setResult(null); setApprovals({});
    }, 'تغییرات پرونده ثبت شد.');
  };
  const download = async (url: string, name: string) => {
    // Only send credentials to the authenticated, same-origin file endpoint.
    if (!/^\/api\/v1\/files\/[a-zA-Z0-9-]+$/.test(url)) { setFeedback('نشانی این فایل معتبر نیست.'); return; }
    await perform(async () => {
      const response = await apiFetch(url);
      if (!response.ok) throw new Error('دریافت فایل انجام نشد.');
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a'); link.href = objectUrl; link.download = name;
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }, 'فایل دریافت شد.');
  };

  return <section className="space-y-5" aria-label="درخواست‌ها و روند انجام">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-black">رسیدگی به درخواست‌ها</h2><p className="mt-1 text-sm text-slate-600">پرونده را باز کنید، مدارک را بررسی کنید و نتیجه رسیدگی را ثبت کنید.</p></div>
      <button className={button} disabled={loading || busy} onClick={() => void onRefresh()}><RefreshCw aria-hidden="true" className={`inline h-4 w-4 ml-2 ${loading ? 'animate-spin' : ''}`} />{loading ? 'در حال دریافت…' : 'به‌روزرسانی'}</button>
    </div>
    {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800">{error} — دریافت اطلاعات کامل نشد؛ دوباره به‌روزرسانی کنید.</p>}
    {feedback && <p role="status" className="rounded-xl border border-purple-200 bg-purple-50 p-4 text-sm text-purple-900">{feedback}</p>}
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      {[
        ['کل پرونده‌ها', requests.length],
        ['در انتظار بررسی', requests.filter(r => r.status === 'pending' || r.status === 'under_review').length],
        ['در حال انجام', requests.filter(r => r.status === 'in_progress').length],
        ['نیازمند مدارک', requests.filter(r => r.status === 'waiting_for_documents').length],
      ].map(([label, count]) => <div key={String(label)} className="sleek-card p-4"><p className="text-sm text-slate-600">{label}</p><p className="mt-2 text-xl font-black text-purple-800">{formatNumber(Number(count))}</p></div>)}
    </div>
    {selected ? <div className="space-y-5">
      <button className={button} disabled={busy || uploading} onClick={() => open(null)}><ArrowRight aria-hidden="true" className="inline w-4 h-4 ml-2" />بازگشت به درخواست‌ها</button>
      <div className="sleek-card p-5 space-y-3 break-words">
        <h3 className="font-black">{serviceTitle(selected.serviceId)} — <bdi>{selected.trackingCode}</bdi></h3>
        <p className="text-sm">وضعیت: {statuses[selected.status]} | متقاضی: {selected.customerName} | <bdi dir="ltr">{selected.customerPhone}</bdi></p>
        <p className="text-sm">ثبت: {selected.created_at} | آخرین تغییر: {selected.updated_at}</p>
        <p className="text-sm">مسئول رسیدگی: {selected.operatorId === currentUser.id ? 'شما' : selected.operatorId ? 'کارشناس دیگر' : 'هنوز مشخص نشده'}</p>
        <p className="text-sm">صورتحساب: {selected.invoice ? `${formatPrice(selected.invoice.amount)} — ${selected.invoice.refunded ? 'بازگشت وجه' : selected.invoice.status === 'paid' ? 'پرداخت‌شده' : 'پرداخت‌نشده'}` : 'صادر نشده'}</p>
        {selected.paymentTrackingCode && <p className="text-sm">رهگیری پرداخت: <bdi>{selected.paymentTrackingCode}</bdi></p>}
      </div>
      <CustomerCases request={selected} requests={requests} serviceTitle={serviceTitle} onOpen={r => open(r.id)} statusLabel={st => statuses[st]} />
      {!selected.operatorId && !['completed', 'rejected', 'cancelled'].includes(selected.status) && <div className="rounded-xl border border-purple-200 bg-purple-50 p-5 space-y-3">
        <h3 className="font-bold">این پرونده هنوز مسئول ندارد</h3>
        <p className="text-sm leading-7">با قبول مسئولیت، این پرونده به شما سپرده می‌شود و وضعیت آن به «در حال انجام» تغییر می‌کند. مشاهده پرونده یا ثبت تغییرات به‌تنهایی به معنی قبول مسئولیت نیست.</p>
        <button className={button} disabled={busy || uploading} onClick={() => void perform(() => onUpdateStatus(selected.id, { operatorId: currentUser.id, status: 'in_progress', messageText: 'پیگیری پرونده توسط مدیر کل آغاز شد.' }), 'مسئولیت پرونده به شما سپرده شد؛ وضعیت: در حال انجام.')}>{busy ? 'در حال ثبت…' : 'قبول مسئولیت و شروع رسیدگی'}</button>
      </div>}
      <div className="sleek-card p-5 space-y-4">
        <h3 className="font-bold">اطلاعات فرم درخواست</h3>
        <dl className="grid sm:grid-cols-2 gap-4 text-sm">
          {Object.entries(selected.formData).filter(([key]) => !key.startsWith('_')).map(([key, value]) => <div key={key} className="min-w-0 break-words"><dt className="text-slate-600">{services.find(s => s.id === selected.serviceId)?.formSchema.find(f => f.name === key)?.label || key}</dt><dd className="mt-1 whitespace-pre-wrap">{String(value)}</dd></div>)}
        </dl>
      </div>
      <div className="sleek-card p-5 space-y-4">
        <h3 className="font-bold">روند انجام و تاریخچه پرونده</h3>
        <ol className="space-y-4 border-r-2 border-purple-200 pr-4">
          {selected.timeline.map(event => <li key={event.id}><p className="text-sm font-bold">{event.title}</p><p className="text-xs text-slate-600 mt-1">{event.timestamp}</p><p className="text-sm mt-1 whitespace-pre-wrap">{event.description}</p></li>)}
        </ol>
        {!selected.timeline.length && <p className="text-sm text-slate-600">هنوز مرحله‌ای ثبت نشده است.</p>}
      </div>
      <fieldset disabled={busy} className="sleek-card p-5 space-y-4">
        <legend className="font-bold">مدارک و نتیجه نهایی</legend>
        {!selected.documents.length && <p className="text-sm text-slate-600">مدرکی بارگذاری نشده است.</p>}
        {selected.documents.map(doc => <div key={doc.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm break-words">{doc.docName && <strong className="block">{doc.docName}</strong>}{doc.name} — {({ approved: 'تأییدشده', rejected: 'ردشده', pending: 'در انتظار بررسی' })[doc.status]}</p><button className={button} onClick={() => void download(doc.url, doc.name)}>دریافت مدرک</button></div>
          <label className="block text-sm">نتیجه بررسی
            <select className={`${control} mt-2`} value={approvals[doc.id]?.status || ''} onChange={e => {
              const value = e.target.value;
              setApprovals(prev => { const next = { ...prev }; if (!value) delete next[doc.id]; else next[doc.id] = { status: value as 'approved' | 'rejected', feedback: prev[doc.id]?.feedback || doc.feedback || '' }; return next; });
            }}><option value="">بدون تغییر</option><option value="approved">تأیید مدرک</option><option value="rejected">رد مدرک</option></select>
          </label>
          {approvals[doc.id]?.status === 'rejected' && <label className="block text-sm">علت رد مدرک<input className={`${control} mt-2`} value={approvals[doc.id]?.feedback || ''} onChange={e => setApprovals(prev => ({ ...prev, [doc.id]: { status: 'rejected', feedback: e.target.value } }))} /></label>}
          {doc.feedback && <p className="text-sm text-slate-600">توضیحات قبلی: {doc.feedback}</p>}
        </div>)}
        {selected.finalDocument && <button className={`${button} max-w-full [overflow-wrap:anywhere]`} onClick={() => void download(selected.finalDocument!.url, selected.finalDocument!.name)}>دریافت نتیجه نهایی: <bdi>{selected.finalDocument.name}</bdi></button>}
        <FileUploader key={`${selected.id}-${selected.finalDocument?.url || ''}`} label="بارگذاری نتیجه نهایی" requiredDocName="سند نهایی" onFileUploaded={setResult} onUploadStart={() => setUploading(true)} onUploadEnd={() => setUploading(false)} />
      </fieldset>
      <fieldset disabled={busy || uploading} className="sleek-card p-5 space-y-4">
        <legend className="font-bold">ثبت اقدامات مدیر کل</legend>
        <label className="block text-sm">وضعیت جدید<select className={`${control} mt-2`} value={nextStatus} onChange={e => setNextStatus(e.target.value)}><option value="">حفظ وضعیت فعلی</option>{Object.entries(statuses).filter(([key]) => key !== 'cancelled').map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <DueControl request={selected} value={dueAt} onChange={setDueAt} />
        <label className="block text-sm">توضیحات برای متقاضی<textarea className={`${control} mt-2`} rows={3} value={note} onChange={e => setNote(e.target.value)} /></label>
        {nextStatus === 'rejected' && selected.invoice?.status === 'paid' && !selected.invoice.refunded && <p className="text-sm text-rose-800">با رد درخواست، مبلغ پرداختی به کیف پول متقاضی بازگردانده می‌شود.</p>}
        <div className="flex flex-wrap gap-3"><button className={`${button} bg-purple-700 text-white hover:bg-purple-800`} onClick={save}>{busy ? 'در حال ثبت…' : 'ثبت تغییرات پرونده'}</button>
        </div>
      </fieldset>
      <div className="sleek-card p-5 space-y-4">
        <h3 className="font-bold">گفتگو با متقاضی</h3>
        <div className="space-y-3 max-h-96 overflow-y-auto">{selected.messages.length ? selected.messages.map(msg => <article key={msg.id} className="rounded-xl bg-slate-50 p-3 break-words"><p className="text-xs text-slate-600">{msg.senderName} — {msg.created_at}</p><p className="text-sm mt-2 whitespace-pre-wrap">{msg.content}</p>{msg.attachmentUrl && <button className={button} disabled={busy} onClick={() => void download(msg.attachmentUrl!, msg.attachmentName || 'پیوست')}>دریافت پیوست</button>}</article>) : <p className="text-sm text-slate-600">هنوز پیامی ثبت نشده است.</p>}</div>
        <form onSubmit={e => { e.preventDefault(); if (message.trim()) void perform(async () => { await onSendMessage(selected.id, message.trim()); setMessage(''); }, 'پیام ارسال شد.'); }} className="space-y-3">
          <label className="block text-sm">متن پیام<textarea className={`${control} mt-2`} value={message} onChange={e => setMessage(e.target.value)} disabled={busy} required /></label>
          <button className={button} disabled={busy || !message.trim()}>ارسال پیام</button>
        </form>
      </div>
    </div> : <>
      <div className="sleek-card p-4 space-y-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="مسئول رسیدگی">{[
          ['all', 'همه درخواست‌ها'], ['mine', 'مسئولیت من'], ['unassigned', 'در انتظار مسئول'],
        ].map(([value, label]) => <button key={value} className={`${button} ${ownerFilter === value ? 'bg-purple-700 text-white hover:bg-purple-800' : ''}`} aria-pressed={ownerFilter === value} onClick={() => { setOwnerFilter(value); setStatusFilter('all'); }}>{label}</button>)}</div>
        <p className="text-sm text-slate-600 leading-7">{ownerFilter === 'mine' ? 'فقط پرونده‌هایی که مسئول رسیدگی آن‌ها شما هستید.' : ownerFilter === 'unassigned' ? 'پرونده‌های باز که هنوز مسئول ندارند؛ برای شروع، پرونده را باز کنید و مسئولیت آن را بپذیرید.' : 'همه پرونده‌های سامانه؛ مسئول هر پرونده روی کارت مشخص است.'}</p>
      </div>
      <div className="sleek-card p-4 grid sm:grid-cols-2 gap-4">
        <label className="text-sm">جستجوی نام، تلفن یا کد رهگیری<input className={`${control} mt-2`} value={query} onChange={e => setQuery(e.target.value)} /></label>
        <label className="text-sm">وضعیت پرونده<select className={`${control} mt-2`} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="all">همه وضعیت‌ها</option>{Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="text-sm">خدمت<select className={`${control} mt-2`} value={serviceFilter} onChange={e => setServiceFilter(e.target.value)}><option value="all">همه خدمات</option>{services.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
        <label className="text-sm">وضعیت پرداخت<select className={`${control} mt-2`} value={paymentFilter} onChange={e => setPaymentFilter(e.target.value)}><option value="all">همه پرداخت‌ها</option><option value="paid">پرداخت‌شده</option><option value="unpaid">پرداخت‌نشده</option><option value="refunded">بازگشت وجه</option></select></label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-600" role="status">{formatNumber(filtered.length)} درخواست</p>
        {(query || statusFilter !== 'all' || serviceFilter !== 'all' || paymentFilter !== 'all' || ownerFilter !== 'all') && <button className={button} onClick={() => { setQuery(''); setStatusFilter('all'); setServiceFilter('all'); setPaymentFilter('all'); setOwnerFilter('all'); }}>پاک کردن فیلترها</button>}
      </div>
      {!filtered.length ? <div className="sleek-card p-8 text-center"><ClipboardList aria-hidden="true" className="w-8 h-8 mx-auto mb-3 text-purple-700" /><p>{loading ? 'در حال دریافت درخواست‌ها…' : error ? 'اطلاعات درخواست‌ها در دسترس نیست.' : requests.length ? 'درخواستی با این فیلترها پیدا نشد.' : 'هنوز درخواستی ثبت نشده است.'}</p></div> : <div className="space-y-3">{filtered.map(r => <article key={r.id} className="sleek-card p-5 space-y-3">
        <div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">{serviceTitle(r.serviceId)}</h3><span className="text-sm text-purple-800">{statuses[r.status]}</span></div>
        <p className="text-sm break-words">{r.customerName} — <bdi>{r.trackingCode}</bdi> — <bdi dir="ltr">{r.customerPhone}</bdi></p>
        <p className="text-sm text-slate-600">مسئول رسیدگی: {r.operatorId === currentUser.id ? 'شما' : r.operatorId ? 'کارشناس دیگر' : 'هنوز مشخص نشده'}</p>
        <p className="text-xs text-slate-600">آخرین تغییر: {r.updated_at} | {r.invoice?.refunded ? 'بازگشت وجه' : r.invoice?.status === 'paid' ? 'پرداخت‌شده' : 'پرداخت‌نشده'}</p>
        <button className={button} onClick={() => open(r.id)}>مشاهده و پیگیری پرونده</button>
      </article>)}</div>}
    </>}
  </section>;
}
