import React, { useEffect, useState } from 'react';
import { apiFetch } from '../utils/api';
import { formatPrice, formatNumber } from '../utils/jalali';
import type { Service } from '../types';

interface Coupon { code: string; kind: string; value: number; cap: number | null; minAmount: number; maxUses: number | null; perUserLimit: number; serviceId: string | null; startsAt: string | null; expiresAt: string | null; enabled: boolean }
interface AdminData {
  settings: { enabled: boolean; reward: number };
  codes: Coupon[];
  uses: { requestId: string; code: string; userId: string; amount: number; createdAt: string }[];
  rewards: { customerId: string; referrerId: string; amount: number; createdAt: string }[];
  links: { userId: string; code: string; enabled: boolean; firstName: string; lastName: string }[];
}
const empty = { code: '', kind: 'percent', value: '10', cap: '', minAmount: '0', maxUses: '', perUserLimit: '1', serviceId: '', startsAt: '', expiresAt: '', enabled: true };
const inputClass = 'w-full min-h-11 rounded-xl border border-slate-300 bg-white p-3 text-sm focus-visible:outline-2 focus-visible:outline-purple-600';
const localDate = (date: string | null) => { if (!date) return ''; const d = new Date(date); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export default function PromotionsAdmin({ services }: { services: Service[] }) {
  const [data, setData] = useState<AdminData | null>(null);
  const [settings, setSettings] = useState({ enabled: false, reward: '0' });
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = async () => {
    const res = await apiFetch('/api/v1/admin/promotions'); const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'دریافت اطلاعات ناموفق بود.');
    setData(body); setSettings({ enabled: body.settings.enabled, reward: String(body.settings.reward) });
  };
  useEffect(() => { load().catch(e => setMessage(e.message)); }, []);
  const save = async (url: string, body: unknown) => {
    setBusy(true); setMessage('');
    try { const res = await apiFetch(url, { method: 'PUT', body: JSON.stringify(body) }); const result = await res.json(); if (!res.ok) throw new Error(result.error); await load(); setMessage('تغییرات ذخیره شد.'); return true; }
    catch (e) { setMessage(e instanceof Error ? e.message : 'خطا در ذخیره اطلاعات'); return false; }
    finally { setBusy(false); }
  };
  const edit = (c: Coupon) => {
    setForm({ code: c.code, kind: c.kind, value: String(c.value), cap: c.cap === null ? '' : String(c.cap), minAmount: String(c.minAmount), maxUses: c.maxUses === null ? '' : String(c.maxUses), perUserLimit: String(c.perUserLimit), serviceId: c.serviceId || '', startsAt: localDate(c.startsAt), expiresAt: localDate(c.expiresAt), enabled: c.enabled });
    setEditing(true);
  };
  return <div className="space-y-6">
    <h2 className="text-xl font-bold">دعوت دوستان و کدهای تخفیف</h2>
    <p role="status" className="min-h-6 text-sm text-slate-700">{message}</p>
    {!data ? <button className="btn-primary min-h-11 px-4" onClick={() => load().catch(e => setMessage(e.message))}>دریافت اطلاعات</button> : <>
      <form className="sleek-card p-5 space-y-4" onSubmit={e => { e.preventDefault(); void save('/api/v1/admin/promotions/referrals', { enabled: settings.enabled, reward: Number(settings.reward) }); }}>
        <h3 className="font-bold">تنظیمات پاداش دعوت</h3>
        <label className="flex items-center gap-3 min-h-11"><input type="checkbox" checked={settings.enabled} onChange={e => setSettings({ ...settings, enabled: e.target.checked })} />فعال بودن دعوت و پرداخت پاداش</label>
        <label className="block space-y-2"><span>پاداش هر ثبت‌نام تأییدشده (تومان)</span><input className={inputClass} type="number" min="0" max="100000000" required value={settings.reward} onChange={e => setSettings({ ...settings, reward: e.target.value })} /></label>
        <p className="text-sm text-slate-600">پاداش به کیف پول معرف واریز می‌شود. اولین لینک دعوت در همان مرورگر ۳ روز اعتبار دارد. تغییر مبلغ فقط بر دعوت‌های آینده اثر دارد.</p>
        <button disabled={busy} className="btn-primary min-h-11 px-5">{busy ? 'در حال ذخیره…' : 'ذخیره تنظیمات دعوت'}</button>
      </form>
      <form className="sleek-card p-5 space-y-4" onSubmit={async e => {
        e.preventDefault();
        if (!editing && data.codes.some(c => c.code === form.code.trim().toUpperCase())) { setMessage('این کد موجود است؛ از گزینه ویرایش استفاده کنید.'); return; }
        const ok = await save(`/api/v1/admin/promotions/discounts/${encodeURIComponent(form.code.trim().toUpperCase())}`, { ...form, value: Number(form.value), minAmount: Number(form.minAmount), cap: form.cap ? Number(form.cap) : null, maxUses: form.maxUses ? Number(form.maxUses) : null, perUserLimit: Number(form.perUserLimit), startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null, expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null });
        if (ok) { setForm(empty); setEditing(false); }
      }}>
        <h3 className="font-bold">{editing ? 'ویرایش کد تخفیف' : 'ساخت کد تخفیف'}</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-2"><span>کد (حروف لاتین، عدد، خط تیره)</span><input className={inputClass} dir="ltr" required pattern="[A-Za-z0-9_-]{3,40}" readOnly={editing} value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} /></label>
          <label className="space-y-2"><span>نوع تخفیف</span><select className={inputClass} value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}><option value="percent">درصدی</option><option value="fixed">مبلغ ثابت (تومان)</option></select></label>
          {([
            ['value', form.kind === 'percent' ? 'درصد تخفیف' : 'مبلغ تخفیف (تومان)', 1],
            ['cap', 'سقف مبلغ تخفیف (تومان، اختیاری)', 1], ['minAmount', 'حداقل مبلغ خدمت (تومان)', 0],
            ['maxUses', 'سقف استفاده کل (خالی: نامحدود)', 1], ['perUserLimit', 'سقف استفاده هر کاربر', 1],
          ] as const).map(([key, label, min]) => <label key={key} className="space-y-2"><span>{label}</span><input className={inputClass} type="number" min={min} max={key === 'value' && form.kind === 'percent' ? 100 : 100000000} required={!['cap', 'maxUses'].includes(key)} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} /></label>)}
          <label className="space-y-2"><span>خدمت مشمول</span><select className={inputClass} value={form.serviceId} onChange={e => setForm({ ...form, serviceId: e.target.value })}><option value="">همه خدمات</option>{services.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
          <label className="space-y-2"><span>شروع اعتبار (اختیاری، ساعت محلی)</span><input className={inputClass} dir="ltr" type="datetime-local" value={form.startsAt} onChange={e => setForm({ ...form, startsAt: e.target.value })} /></label>
          <label className="space-y-2"><span>پایان اعتبار (اختیاری، ساعت محلی)</span><input className={inputClass} dir="ltr" type="datetime-local" value={form.expiresAt} onChange={e => setForm({ ...form, expiresAt: e.target.value })} /></label>
        </div>
        <label className="flex gap-3 items-center min-h-11"><input type="checkbox" checked={form.enabled} onChange={e => setForm({ ...form, enabled: e.target.checked })} />کد فعال باشد</label>
        <p className="text-sm text-slate-600">هر کد هنگام صدور فاکتور یک استفاده محسوب می‌شود، حتی اگر پرداخت بعداً انجام شود. لغو پرونده سهمیه را بازنمی‌گرداند. ویرایش روی فاکتورهای قبلی اثر ندارد.</p>
        <div className="flex flex-wrap gap-3"><button disabled={busy} className="btn-primary min-h-11 px-5">{busy ? 'در حال ذخیره…' : 'ذخیره کد تخفیف'}</button>{editing && <button type="button" className="min-h-11 px-5 border border-slate-300 rounded-xl" onClick={() => { setForm(empty); setEditing(false); }}>انصراف از ویرایش</button>}</div>
      </form>
      <section className="sleek-card p-5 space-y-3"><h3 className="font-bold">کدهای تخفیف ({formatNumber(data.codes.length)})</h3>
        {data.codes.length === 0 && <p className="text-sm">هنوز کدی ساخته نشده است.</p>}
        {data.codes.map(c => <div key={c.code} className="border-b border-slate-200 py-3 flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><b dir="ltr" className="break-all">{c.code}</b><p className="text-sm text-slate-600">{c.kind === 'percent' ? `${formatNumber(c.value)} درصد` : formatPrice(c.value)} · {c.enabled ? 'فعال' : 'غیرفعال'} · هر کاربر {formatNumber(c.perUserLimit)} بار{c.expiresAt ? ` · پایان: ${new Date(c.expiresAt).toLocaleString('fa-IR')}` : ''}</p></div><button disabled={busy} type="button" className="min-h-11 px-4 rounded-xl border border-slate-300" onClick={() => edit(c)}>ویرایش {c.code}</button></div>)}
      </section>
      <section className="sleek-card p-5 space-y-3"><h3 className="font-bold">مدیریت معرف‌ها</h3>
        {data.links.length === 0 && <p className="text-sm">هنوز لینک دعوتی ایجاد نشده است.</p>}
        {data.links.map(l => <div key={l.userId} className="py-3 border-b border-slate-200 flex flex-wrap justify-between gap-3"><div><p>{l.firstName} {l.lastName} · {l.enabled ? 'فعال' : 'غیرفعال'}</p><p dir="ltr" className="text-xs break-all">{l.userId}</p></div><button disabled={busy} className="min-h-11 px-4 rounded-xl border border-slate-300" onClick={() => save(`/api/v1/admin/promotions/referrals/${encodeURIComponent(l.userId)}`, { enabled: !l.enabled })}>{l.enabled ? 'غیرفعال کردن' : 'فعال کردن'}</button></div>)}
      </section>
      <section className="sleek-card p-5 space-y-3"><h3 className="font-bold">۲۰۰ پاداش اخیر دعوت</h3>
        {data.rewards.length === 0 && <p className="text-sm">پاداشی ثبت نشده است.</p>}
        {data.rewards.map(r => <div key={r.customerId} className="text-sm border-b border-slate-200 py-3 break-words"><p>معرف: <bdi>{r.referrerId}</bdi> · کاربر جدید: <bdi>{r.customerId}</bdi></p><p>{formatPrice(r.amount)} · {new Date(r.createdAt).toLocaleString('fa-IR')}</p></div>)}
      </section>
      <section className="sleek-card p-5 space-y-3"><h3 className="font-bold">۲۰۰ استفاده اخیر تخفیف</h3>
        {data.uses.length === 0 && <p className="text-sm">استفاده‌ای ثبت نشده است.</p>}
        {data.uses.map(u => <div key={u.requestId} className="text-sm border-b border-slate-200 py-3 break-words"><p><bdi>{u.code}</bdi> · پرونده: <bdi>{u.requestId}</bdi> · کاربر: <bdi>{u.userId}</bdi></p><p>{formatPrice(u.amount)} · {new Date(u.createdAt).toLocaleString('fa-IR')}</p></div>)}
      </section>
    </>}
  </div>;
}
